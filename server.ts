import express from "express";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import mammoth from "mammoth";
import { GoogleGenAI } from "@google/genai";
import { initializeApp, getApps, getApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load projectId from firebase-applet-config.json for token verification only (no IAM required)
const firebaseConfigPath = path.resolve(__dirname, "firebase-applet-config.json");
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, "utf-8"))
  : { projectId: process.env.FIREBASE_PROJECT_ID || "" };

if (firebaseConfig.projectId) {
  const adminApp = getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId });
  void adminApp;
}

const app = express();
app.use(express.json({ limit: "10mb" }));

interface AuthenticatedRequest extends express.Request {
  uid?: string;
  userEmail?: string;
}

// Verify Firebase ID token on all /api/* routes
const requireAuth: express.RequestHandler = async (
  req: AuthenticatedRequest,
  res,
  next
) => {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Please sign in with Google to use AI features." });
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: "Missing authentication token." });
    }
    const decoded = await getAuth().verifyIdToken(token);
    if (!decoded.email_verified) {
      return res.status(403).json({ error: "A verified Google email is required." });
    }
    req.uid = decoded.uid;
    req.userEmail = decoded.email;
    return next();
  } catch (err) {
    console.error("Auth token verification failed:", err);
    return res.status(401).json({ error: "Session expired. Please sign in with Google again." });
  }
};

const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
};

const MODEL_NAME = "gemini-helium";

const VERIFIED_PROVIDER_URLS: Record<string, { url: string; certNote: string }> = {
  "IBM SkillsBuild": {
    url: "https://skillsbuild.org/",
    certNote: "Verified Free Digital Credential (account required)",
  },
  "Microsoft Learn": {
    url: "https://learn.microsoft.com/en-us/training/",
    certNote: "Free Learning Badge (certification exams are paid)",
  },
  "Cisco Networking Academy": {
    url: "https://www.netacad.com/",
    certNote: "Free Course Completion Badge on selected tracks",
  },
  freeCodeCamp: {
    url: "https://www.freecodecamp.org/learn/",
    certNote: "Verified Free Certification after graded projects",
  },
  "MongoDB University": {
    url: "https://learn.mongodb.com/",
    certNote: "Free Proof of Completion (official cert exam paid)",
  },
  "AWS Skill Builder": {
    url: "https://skillbuilder.aws/",
    certNote: "Free Digital Course Badge on foundational tracks",
  },
  Scaler: {
    url: "https://www.scaler.com/topics/",
    certNote: "Free Topics Learning Resource (verify certificate terms on provider site)",
  },
};

const handleGeminiError = (res: express.Response, err: unknown) => {
  console.error("Gemini API error:", err);
  const message =
    err instanceof Error ? err.message : "An unexpected AI service error occurred.";
  if (
    message.includes("API_KEY_INVALID") ||
    message.includes("PERMISSION_DENIED") ||
    message.includes("403")
  ) {
    return res.status(403).json({
      error: "Please check your GEMINI_API_KEY in Settings > Secrets and try again.",
    });
  }
  if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
    return res.status(429).json({
      error: "AI service rate limit reached. Please wait a moment and try again.",
    });
  }
  return res.status(502).json({ error: message });
};

const isSafeUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
};

// Parse PDF, DOCX, or TXT resume uploads (base64 encoded JSON)
app.post("/api/parse-resume", requireAuth, async (req, res) => {
  try {
    const { fileName, mimeType, base64Data } = req.body ?? {};
    if (
      typeof fileName !== "string" ||
      typeof base64Data !== "string" ||
      !fileName.trim() ||
      !base64Data.trim()
    ) {
      return res.status(400).json({ error: "File name and file contents are required." });
    }

    const buffer = Buffer.from(base64Data, "base64");
    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(413).json({ error: "Resume file must be 5 MB or smaller." });
    }

    const lower = fileName.toLowerCase();

    if (lower.endsWith(".txt") || mimeType === "text/plain") {
      const text = buffer.toString("utf-8").trim().slice(0, 25000);
      if (!text) {
        return res.status(400).json({ error: "Uploaded text file appears to be empty." });
      }
      return res.json({ text, parser: "utf8-text" });
    }

    if (
      lower.endsWith(".docx") ||
      mimeType ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const result = await mammoth.extractRawText({ buffer });
      const text = (result.value || "").trim().slice(0, 25000);
      if (!text) {
        return res
          .status(400)
          .json({ error: "Could not extract text from DOCX. Please paste the resume text." });
      }
      return res.json({ text, parser: "mammoth-docx" });
    }

    if (lower.endsWith(".pdf") || mimeType === "application/pdf") {
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: "GEMINI_API_KEY is required to extract text from PDF files.",
        });
      }
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          "Extract the literal readable text of this resume PDF faithfully. " +
          "Preserve section headers, bullet lines, skills, dates, and project names. " +
          "Do NOT summarize, improve, or invent any content.",
        input: [
          {
            type: "document",
            mime_type: "application/pdf",
            data: base64Data,
          },
          {
            type: "text",
            text: "Extract all readable text from this resume document verbatim.",
          },
        ],
        generation_config: { thinking_level: "low" },
        store: false,
      });
      const text = interaction.output_text?.trim().slice(0, 25000) || "";
      if (!text) {
        return res.status(422).json({
          error: "Could not extract text from this PDF. Try pasting your resume text instead.",
        });
      }
      return res.json({ text, parser: "gemini-pdf" });
    }

    return res.status(400).json({
      error: "Unsupported file format. Please upload a PDF, DOCX, or TXT file.",
    });
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

// Generate a tailored Target Job Description prompt based on the candidate's resume
app.post("/api/generate-jd", requireAuth, async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
      });
    }

    const { resumeText, targetRole, experienceLevel } = req.body ?? {};
    if (typeof resumeText !== "string" || !resumeText.trim()) {
      return res.status(400).json({ error: "Please upload or paste a resume first." });
    }

    const ALLOWED_ROLES = [
      "Data Analyst",
      "Python Developer",
      "Frontend Developer",
      "Software Engineer",
      "AI/ML Engineer",
    ] as const;

    const safeRole =
      typeof targetRole === "string" && (ALLOWED_ROLES as readonly string[]).includes(targetRole)
        ? targetRole
        : "Data Analyst";

    const schema = {
      type: "object",
      properties: {
        suggestedRole: {
          type: "string",
          enum: [...ALLOWED_ROLES],
        },
        jobDescription: { type: "string" },
        rationale: { type: "string" },
        matchedHighlights: {
          type: "array",
          items: { type: "string" },
        },
      },
      required: ["suggestedRole", "jobDescription", "rationale", "matchedHighlights"],
    };

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are SkillBridge AI, a career benchmarking assistant. " +
        "Read the candidate's resume and write a realistic, specific Target Job Description prompt tailored to their actual background, experience level, and selected role. " +
        "Pick `suggestedRole` from the exact allowed enum matching the strongest realistic fit for the resume. " +
        "Write `jobDescription` in plain, realistic hiring-post style (6-9 crisp bullet lines or short sections: Role Summary, Core Responsibilities, Required Skills, Nice-to-Have). " +
        "Blend skills already visible in the resume with 2-3 realistic next-level requirements for that role so the candidate gets an honest, actionable gap analysis—never fabricate fake company names or claim the candidate already has the missing skills. " +
        "Keep `rationale` to 1 short sentence explaining why this JD fits their resume, and `matchedHighlights` to 2-4 concise skills/strengths spotted in the resume.",
      input:
        `Selected Target Role: ${safeRole}\n` +
        `Experience Level: ${String(experienceLevel ?? "Student / Grad").slice(0, 60)}\n\n` +
        `Resume Text:\n${resumeText.slice(0, 12000)}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      return res.status(502).json({ error: "No job description prompt returned from Gemini." });
    }

    const parsed = JSON.parse(jsonStr);
    const suggestedRole = (ALLOWED_ROLES as readonly string[]).includes(parsed.suggestedRole)
      ? parsed.suggestedRole
      : safeRole;
    const jobDescription = String(parsed.jobDescription ?? "").trim().slice(0, 6000);
    if (!jobDescription) {
      return res.status(502).json({ error: "Empty job description generated." });
    }

    return res.json({
      suggestedRole,
      jobDescription,
      rationale: String(parsed.rationale ?? "").trim().slice(0, 240),
      matchedHighlights: Array.isArray(parsed.matchedHighlights)
        ? parsed.matchedHighlights
            .map((h: unknown) => String(h ?? "").trim().slice(0, 50))
            .filter(Boolean)
            .slice(0, 4)
        : [],
    });
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

// Semantic Resume vs Job Description Analysis
app.post("/api/analyze", requireAuth, async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
      });
    }

    const { resumeText, targetRole, jobDescription } = req.body ?? {};
    if (
      typeof resumeText !== "string" ||
      !resumeText.trim() ||
      typeof targetRole !== "string" ||
      !targetRole.trim()
    ) {
      return res.status(400).json({
        error: "Resume text and target role are required.",
      });
    }

    const safeJd = typeof jobDescription === "string" ? jobDescription.slice(0, 8000) : "";
    const safeResume = resumeText.slice(0, 15000);

    const skillItemSchema = {
      type: "object",
      properties: {
        name: { type: "string" },
        badge: { type: "string" },
        evidence: { type: "string" },
        note: { type: "string" },
        importance: { type: "string" },
        recommendedImprovement: { type: "string" },
        actionLabel: { type: "string" },
        actionRoute: { type: "string" },
      },
      required: [
        "name",
        "badge",
        "evidence",
        "note",
        "importance",
        "recommendedImprovement",
        "actionLabel",
        "actionRoute",
      ],
    };

    const schema = {
      type: "object",
      properties: {
        currentScore: { type: "number" },
        projectedScore: { type: "number" },
        breakdown: {
          type: "object",
          properties: {
            coreSkills: {
              type: "object",
              properties: { score: { type: "number" }, note: { type: "string" } },
              required: ["score", "note"],
            },
            experienceRelevance: {
              type: "object",
              properties: { score: { type: "number" }, note: { type: "string" } },
              required: ["score", "note"],
            },
            projectsProof: {
              type: "object",
              properties: { score: { type: "number" }, note: { type: "string" } },
              required: ["score", "note"],
            },
            atsAlignment: {
              type: "object",
              properties: { score: { type: "number" }, note: { type: "string" } },
              required: ["score", "note"],
            },
          },
          required: ["coreSkills", "experienceRelevance", "projectsProof", "atsAlignment"],
        },
        counts: {
          type: "object",
          properties: {
            matched: { type: "number" },
            transferable: { type: "number" },
            weak: { type: "number" },
            missing: { type: "number" },
          },
          required: ["matched", "transferable", "weak", "missing"],
        },
        skills: {
          type: "object",
          properties: {
            matched: { type: "array", items: skillItemSchema },
            transferable: { type: "array", items: skillItemSchema },
            weak: { type: "array", items: skillItemSchema },
            missing: { type: "array", items: skillItemSchema },
          },
          required: ["matched", "transferable", "weak", "missing"],
        },
        reframing: {
          type: "object",
          properties: {
            original: { type: "string" },
            improved: { type: "string" },
          },
          required: ["original", "improved"],
        },
        fitSummary: {
          type: "object",
          properties: {
            strongest: { type: "string" },
            transferable: { type: "string" },
            gaps: { type: "string" },
            nextSteps: { type: "string" },
          },
          required: ["strongest", "transferable", "gaps", "nextSteps"],
        },
      },
      required: [
        "currentScore",
        "projectedScore",
        "breakdown",
        "counts",
        "skills",
        "reframing",
        "fitSummary",
      ],
    };

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are SkillBridge AI, an honest, semantic resume-to-role analyzer. " +
        "Evaluate actual resume evidence—do NOT rely on simple keyword matching. " +
        "Quote exact evidence lines from the resume whenever available. " +
        "Never invent experience, metrics, projects, or tools that are not present. " +
        "Provide 2-3 items in each of skills.matched, skills.transferable, skills.weak, and skills.missing. " +
        "Set actionRoute strictly to one of: 'roadmap', 'projects', 'resume-builder', or 'none'. " +
        "Set counts to realistic total skill counts matching your evaluation. " +
        "Scores must be integers between 0 and 100, and projectedScore >= currentScore (capped at 96). " +
        "Pick an actual weak bullet from the resume for reframing.original and rewrite it factually without adding invented metrics or tools for reframing.improved.",
      input: `Target Role: ${targetRole}\n\nJob Description:\n${
        safeJd || "Standard entry-level requirements for " + targetRole
      }\n\nResume Text:\n${safeResume}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      return res.status(502).json({ error: "No analysis output returned from Gemini." });
    }

    const parsed = JSON.parse(jsonStr);
    const safeSkills = {
      matched: Array.isArray(parsed.skills?.matched) ? parsed.skills.matched : [],
      transferable: Array.isArray(parsed.skills?.transferable) ? parsed.skills.transferable : [],
      weak: Array.isArray(parsed.skills?.weak) ? parsed.skills.weak : [],
      missing: Array.isArray(parsed.skills?.missing) ? parsed.skills.missing : [],
    };
    return res.json({
      ...parsed,
      skills: safeSkills,
      counts: {
        matched: safeSkills.matched.length,
        transferable: safeSkills.transferable.length,
        weak: safeSkills.weak.length,
        missing: safeSkills.missing.length,
      },
    });
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

// Authentic Resume Bullet Reframing
app.post("/api/rewrite", requireAuth, async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
      });
    }

    const { bullet, targetRole, context, strictGuardrails } = req.body ?? {};
    if (typeof bullet !== "string" || !bullet.trim()) {
      return res.status(400).json({ error: "Original bullet text is required." });
    }

    const useStrictGuardrails = strictGuardrails !== false;
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are an ethical Resume Authenticity Translator. Rewrite the given resume sentence so it is clearer, stronger, and better aligned with the target role. " +
        (useStrictGuardrails
          ? "CRITICAL: Do NOT add any achievements, metrics, numbers, percentages, technologies, or responsibilities that were not present in the original sentence or provided verified context. "
          : "Keep the wording honest and aligned with the original sentence without inventing major unverified claims. ") +
        "Return only the rewritten sentence as plain text (no quotes, no explanation).",
      input: `Target Role: ${String(targetRole ?? "Data Analyst").slice(0, 80)}\nVerified Context:\n${String(
        context ?? ""
      ).slice(0, 1200)}\nOriginal Sentence:\n${bullet.trim().slice(0, 600)}`,
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const improved = interaction.output_text?.trim().replace(/^["']|["']$/g, "");
    if (!improved) {
      return res.status(502).json({ error: "No rewrite returned from Gemini." });
    }

    const warnings: string[] = [];
    if (useStrictGuardrails) {
      const sourceText = `${bullet}\n${String(context ?? "")}`;
      const numRe = /(?:[$€£]\s?\d[\d,.]*[kKmMbB]?|\b\d[\d,.]*\s?(?:%|\+|x|X|k|K|m|M|b|B)?\b)/g;
      const srcNums = new Set((sourceText.match(numRe) ?? []).map((n) => n.replace(/\s+/g, "").toLowerCase()));
      const newNums = Array.from(
        new Set(
          (improved.match(numRe) ?? [])
            .map((n) => n.replace(/\s+/g, "").toLowerCase())
            .filter((n) => !srcNums.has(n))
        )
      );
      if (newNums.length > 0) {
        warnings.push(
          `Contains metric(s)/number(s) not in original bullet or context: ${newNums.join(", ")}.`
        );
      }
    }

    return res.json({ improved, warnings });
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

// Personalized Learning Roadmap Generation (grounded to verified real providers)
app.post("/api/roadmap", requireAuth, async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
      });
    }

    const { targetRole, experienceLevel, missingSkills, weakSkills, jobDescription } =
      req.body ?? {};
    const providers = Object.keys(VERIFIED_PROVIDER_URLS);

    const schema = {
      type: "object",
      properties: {
        rationale: { type: "string" },
        courses: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              stepLabel: { type: "string" },
              title: { type: "string" },
              provider: { type: "string" },
              description: { type: "string" },
              hours: { type: "number" },
              impactPct: { type: "number" },
              level: { type: "string", enum: ["Beginner", "Intermediate", "Advanced"] },
              relatedSkill: { type: "string" },
              isFreeLearning: { type: "boolean" },
              hasFreeCertificate: { type: "boolean" },
              highlights: { type: "array", items: { type: "string" } },
              miniProjectTitle: { type: "string" },
              miniProjectOutcome: { type: "string" },
            },
            required: [
              "id",
              "stepLabel",
              "title",
              "provider",
              "description",
              "hours",
              "impactPct",
              "level",
              "relatedSkill",
              "isFreeLearning",
              "hasFreeCertificate",
              "highlights",
              "miniProjectTitle",
              "miniProjectOutcome",
            ],
          },
        },
      },
      required: ["rationale", "courses"],
    };

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are SkillBridge AI's curriculum architect. Generate 4 sequenced learning steps directly closing the user's missing and weak skills. " +
        `Choose provider strictly from this exact list: ${providers.join(", ")}. ` +
        "Do NOT invent URLs. Only set hasFreeCertificate=true when the provider genuinely offers a free credential (IBM SkillsBuild or freeCodeCamp). " +
        "Make each id lowercase alphanumeric with hyphens only (e.g. 'sql-fundamentals'). " +
        "Keep hours between 4 and 20 and impactPct between 3 and 12.",
      input:
        `Target Role: ${String(targetRole ?? "Data Analyst")}\n` +
        `Experience Level: ${String(experienceLevel ?? "Student / Grad")}\n` +
        `Missing Skills: ${Array.isArray(missingSkills) ? missingSkills.join(", ") : "SQL, Power BI"}\n` +
        `Weak Skills: ${Array.isArray(weakSkills) ? weakSkills.join(", ") : "Data Cleaning"}\n` +
        `Job Description: ${String(jobDescription ?? "").slice(0, 1500)}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      return res.status(502).json({ error: "No roadmap generated." });
    }

    const parsed = JSON.parse(jsonStr);
    const sanitizedCourses = (Array.isArray(parsed.courses) ? parsed.courses : [])
      .slice(0, 6)
      .map((c: Record<string, unknown>, idx: number) => {
        const providerName =
          typeof c.provider === "string" && VERIFIED_PROVIDER_URLS[c.provider]
            ? c.provider
            : "Microsoft Learn";
        const providerMeta = VERIFIED_PROVIDER_URLS[providerName];
        const safeId = String(c.id || `step-${idx + 1}`)
          .toLowerCase()
          .replace(/[^a-z0-9\-]/g, "-")
          .slice(0, 60);
        const level =
          c.level === "Intermediate" || c.level === "Advanced" ? c.level : "Beginner";
        const hours = Math.max(2, Math.min(40, Math.round(Number(c.hours) || 8)));
        const tags = ["all"];
        if (Boolean(c.hasFreeCertificate)) tags.push("certificate");
        if (hours <= 10) tags.push("under10");
        tags.push(level.toLowerCase());

        return {
          id: safeId || `course-${idx + 1}`,
          stepLabel: String(c.stepLabel || `STEP 0${idx + 1}`),
          title: String(c.title || "Core Skill Course"),
          provider: providerName,
          certificate: providerMeta.certNote,
          description: String(c.description || ""),
          hours,
          impactPct: Math.max(2, Math.min(15, Math.round(Number(c.impactPct) || 6))),
          level,
          relatedSkill: String(c.relatedSkill || targetRole || "Core Skill"),
          isFreeLearning: Boolean(c.isFreeLearning !== false),
          tags,
          courseUrl: providerMeta.url,
          highlights: Array.isArray(c.highlights)
            ? c.highlights.slice(0, 5).map((h) => String(h))
            : [],
          miniProject: {
            label: `ATTACHED MINI-PROJECT • ${Math.max(2, Math.round(hours * 0.4))} HOURS`,
            title: String(c.miniProjectTitle || `Apply ${String(c.relatedSkill || "Skill")}`),
            outcome: String(c.miniProjectOutcome || "Demonstrate verified practical output."),
          },
        };
      });

    return res.json({
      rationale: String(parsed.rationale || ""),
      courses: sanitizedCourses,
    });
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

// Guided Mini-Project Generation
app.post("/api/projects/generate", requireAuth, async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
      });
    }

    const { targetRole, skillGap, experienceLevel } = req.body ?? {};
    const schema = {
      type: "object",
      properties: {
        title: { type: "string" },
        objective: { type: "string" },
        difficulty: { type: "string", enum: ["Beginner", "Intermediate", "Advanced"] },
        duration: { type: "string" },
        skillTag: { type: "string" },
        requiredTools: { type: "array", items: { type: "string" } },
        skillsDemonstrated: { type: "array", items: { type: "string" } },
        architecture: { type: "string" },
        workflowSteps: { type: "array", items: { type: "string" } },
        instructions: { type: "array", items: { type: "string" } },
        learningObjectives: { type: "array", items: { type: "string" } },
        milestones: { type: "array", items: { type: "string" } },
        acceptanceCriteria: { type: "array", items: { type: "string" } },
        deliverables: { type: "array", items: { type: "string" } },
        sampleSnippet: { type: "string" },
      },
      required: [
        "title",
        "objective",
        "difficulty",
        "duration",
        "skillTag",
        "requiredTools",
        "skillsDemonstrated",
        "architecture",
        "workflowSteps",
        "instructions",
        "learningObjectives",
        "milestones",
        "acceptanceCriteria",
        "deliverables",
        "sampleSnippet",
      ],
    };

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are a practical technical mentor designing a hands-on portfolio mini-project that proves a missing/weak skill authentically. " +
        "Provide 5 clear milestones, 4-5 workflowSteps, 3-5 acceptanceCriteria, 3-4 deliverables, and a concise starter code/query snippet.",
      input:
        `Target Role: ${String(targetRole ?? "Data Analyst")}\n` +
        `Target Skill Gap: ${String(skillGap ?? "Power BI & SQL")}\n` +
        `Experience Level: ${String(experienceLevel ?? "Student / Grad")}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      return res.status(502).json({ error: "No project generated." });
    }
    return res.json(JSON.parse(jsonStr));
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

// Transparent Project Submission Evaluation against Acceptance Criteria
app.post("/api/projects/evaluate", requireAuth, async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
      });
    }

    const { project, submission, milestonesCompleted, totalMilestones } = req.body ?? {};
    if (!project || !submission) {
      return res.status(400).json({ error: "Project and submission details are required." });
    }

    const repoUrl = String(submission.repoUrl ?? "").trim();
    if (repoUrl && !isSafeUrl(repoUrl)) {
      return res.status(400).json({ error: "Repository URL must use http:// or https://." });
    }

    const schema = {
      type: "object",
      properties: {
        status: { type: "string", enum: ["Needs Improvement", "Verified"] },
        summary: { type: "string" },
        criteriaResults: {
          type: "array",
          items: {
            type: "object",
            properties: {
              criterion: { type: "string" },
              met: { type: "boolean" },
              feedback: { type: "string" },
            },
            required: ["criterion", "met", "feedback"],
          },
        },
        demonstratedSkills: { type: "array", items: { type: "string" } },
        factualResumeDescription: { type: "string" },
        technologiesUsed: { type: "array", items: { type: "string" } },
        achievements: { type: "array", items: { type: "string" } },
      },
      required: [
        "status",
        "summary",
        "criteriaResults",
        "demonstratedSkills",
        "factualResumeDescription",
        "technologiesUsed",
        "achievements",
      ],
    };

    const evidenceBundle =
      `GitHub/Demo URL: ${repoUrl || "(none provided)"}\n` +
      `Description: ${String(submission.description ?? "").slice(0, 3000)}\n` +
      `Source Code / Query Snippet:\n${String(submission.codeSnippet ?? "").slice(0, 4000)}\n` +
      `Final Report / Insights:\n${String(submission.reportText ?? "").slice(0, 3000)}\n` +
      `Attached Evidence Files: ${
        Array.isArray(submission.evidenceFiles)
          ? submission.evidenceFiles.join(", ")
          : "(none)"
      }\n` +
      `Milestones Checked: ${Number(milestonesCompleted ?? 0)} / ${Number(totalMilestones ?? 5)}`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are a transparent, strict technical evidence reviewer for SkillBridge AI. " +
        "Evaluate the user's SUBMITTED evidence against the project's acceptance criteria. " +
        "IMPORTANT: Do NOT mark a project 'Verified' merely because milestones were checked. " +
        "If the description, code snippet, and report are missing, generic, or fail to demonstrate the acceptance criteria, return 'Needs Improvement' with specific feedback. " +
        "Only return 'Verified' when the submitted artifacts concretely show work meeting the core acceptance criteria. " +
        "For factualResumeDescription, technologiesUsed, and achievements, include ONLY what the user actually submitted—never fabricate metrics or tools.",
      input:
        `Project: ${String(project.title ?? "")}\n` +
        `Required Skills: ${
          Array.isArray(project.skillsDemonstrated)
            ? project.skillsDemonstrated.join(", ")
            : ""
        }\n` +
        `Acceptance Criteria:\n${
          Array.isArray(project.acceptanceCriteria)
            ? project.acceptanceCriteria.map((c: string, i: number) => `${i + 1}. ${c}`).join("\n")
            : ""
        }\n\nSUBMITTED EVIDENCE:\n${evidenceBundle}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      return res.status(502).json({ error: "No evaluation output returned." });
    }
    return res.json(JSON.parse(jsonStr));
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

// Context-Aware AI Project Mentor
app.post("/api/mentor", requireAuth, async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
      });
    }

    const { action, question, projectTitle, objective, acceptanceCriteria, milestonesDone, totalMilestones } =
      req.body ?? {};
    const promptText =
      typeof question === "string" && question.trim()
        ? question.trim().slice(0, 1200)
        : `Provide targeted mentoring for "${String(action ?? "Ask for hints")}" on this mini-project.`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are the SkillBridge AI Project Mentor helping a student build a hands-on portfolio project. " +
        "Guide the learner with concepts, hints, error explanations, acceptance-criteria clarity, and review advice—never hand over the entire finished solution. " +
        "Keep responses crisp (2-4 plain sentences).",
      input:
        `Project: ${String(projectTitle ?? "SQL Sales Analysis Dashboard")}\n` +
        `Objective: ${String(objective ?? "").slice(0, 500)}\n` +
        `Progress: ${Number(milestonesDone ?? 0)} of ${Number(totalMilestones ?? 5)} milestones completed.\n` +
        `Acceptance Criteria: ${
          Array.isArray(acceptanceCriteria) ? acceptanceCriteria.join(" | ") : ""
        }\n` +
        `Action/Question: ${promptText}`,
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      return res.status(502).json({ error: "No mentor response returned from Gemini." });
    }
    return res.json({ reply });
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

// Grounded multi-mode AI Career Copilot
app.post("/api/copilot", requireAuth, async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
      });
    }

    const { message, history, context, mode: rawMode } = req.body ?? {};
    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "A message is required." });
    }

    const ALLOWED_MODES = ["coach", "resume", "interview", "project"] as const;
    type CopilotMode = (typeof ALLOWED_MODES)[number];
    const mode: CopilotMode = ALLOWED_MODES.includes(rawMode) ? rawMode : "coach";

    const ALLOWED_ACTION_ROUTES = [
      "none",
      "analyzer",
      "roadmap",
      "projects",
      "resume-builder",
      "profile",
    ] as const;

    const modeInstructions: Record<CopilotMode, string> = {
      coach:
        "MODE: Career Coach. Help the user prioritize the highest-leverage skill gaps, explain their readiness breakdown honestly, build focused study/project plans, and map out practical next steps.",
      resume:
        "MODE: Resume Reviewer. Critique the user's resume truthfully against the target role and job description, tighten weak bullets using ONLY facts present in the resume or verified projects, and flag missing ATS keywords. Never invent metrics, percentages, employers, or tools.",
      interview:
        "MODE: Interview Prep. Act as a realistic technical and behavioral interviewer for the target role. Ask sharp role-specific or STAR questions grounded in the user's resume and gaps, or give concrete, constructive feedback when the user shares an answer.",
      project:
        "MODE: Project Guide. Mentor the user on their active mini-project or portfolio ideas. Explain architecture, concepts, debugging clues, SQL/code hints, and what concrete evidence satisfies acceptance criteria—without handing over a complete finished copy-paste solution.",
    };

    const historyText = Array.isArray(history)
      ? history
          .slice(-10)
          .map((m: { role?: string; text?: string }) =>
            `${m.role === "user" ? "User" : "Copilot"}: ${String(m.text ?? "").slice(0, 700)}`
          )
          .join("\n")
      : "";

    const breakdown = context?.breakdown;
    const breakdownText = breakdown
      ? `Core Skills ${Number(breakdown.coreSkills?.score ?? 0)}% (${String(
          breakdown.coreSkills?.note ?? ""
        ).slice(0, 120)}) | Experience Relevance ${Number(
          breakdown.experienceRelevance?.score ?? 0
        )}% | Projects Proof ${Number(breakdown.projectsProof?.score ?? 0)}% | ATS Alignment ${Number(
          breakdown.atsAlignment?.score ?? 0
        )}%`
      : "Not yet analyzed";

    const roadmapList = Array.isArray(context?.roadmapCourses)
      ? context.roadmapCourses
          .slice(0, 8)
          .map(
            (c: { title?: string; provider?: string; relatedSkill?: string }) =>
              `${String(c.title ?? "")} (${String(c.provider ?? "")}${
                c.relatedSkill ? ` - ${c.relatedSkill}` : ""
              })`
          )
          .join("; ")
      : "None";

    const rawUserName = String(context?.userName ?? "").trim();
    const firstName = rawUserName ? rawUserName.split(/\s+/)[0].replace(/[^a-zA-Z'-]/g, "").slice(0, 30) : "";
    const hasPriorAssistantMessage = Array.isArray(history)
      ? history.some((m: { role?: string }) => m.role === "assistant")
      : false;

    const ctxSummary = context
      ? `User Name: ${firstName || "Learner"}\n` +
        `Resume File: ${String(context.resumeFileName ?? "Uploaded resume")}\n` +
        `Target Role: ${String(context.targetRole ?? "Data Analyst")}\n` +
        `Experience Level: ${String(context.experienceLevel ?? "Student / Grad")}\n` +
        `Job Description: ${String(context.jobDescription ?? "").slice(0, 1000)}\n` +
        `Current Readiness: ${Number(context.readiness ?? 0)}% (Projected: ${Number(
          context.projected ?? 0
        )}%)\n` +
        `Explainable Breakdown: ${breakdownText}\n` +
        `Recent Score Changes: ${
          Array.isArray(context.readinessReasons)
            ? context.readinessReasons.slice(0, 4).join("; ")
            : "None yet"
        }\n` +
        `Matched Skills: ${
          Array.isArray(context.matchedSkills) ? context.matchedSkills.join(", ") || "None" : "None"
        }\n` +
        `Transferable Skills: ${
          Array.isArray(context.transferableSkills)
            ? context.transferableSkills.join(", ") || "None"
            : "None"
        }\n` +
        `Weak Skills: ${
          Array.isArray(context.weakSkills) ? context.weakSkills.join(", ") || "None" : "None"
        }\n` +
        `Missing Skills: ${
          Array.isArray(context.gaps) ? context.gaps.join(", ") || "None" : "None"
        }\n` +
        `Active Roadmap Courses: ${roadmapList}\n` +
        `Completed Courses (study tracking only—does NOT prove mastery): ${
          Array.isArray(context.completedCourseTitles)
            ? context.completedCourseTitles.join(", ") || "None"
            : "None"
        }\n` +
        `Active Mini-Project: ${String(context.activeProjectTitle ?? "None")} [${String(
          context.activeProjectStatus ?? "Not Submitted"
        )}] (${Number(context.completedMilestones ?? 0)} / ${Number(
          context.totalMilestones ?? 0
        )} milestones checked)\n` +
        `Verified Projects: ${
          Array.isArray(context.verifiedProjects)
            ? context.verifiedProjects.join(", ") || "None yet"
            : "None yet"
        }\n` +
        `Verified Skills: ${
          Array.isArray(context.verifiedSkills)
            ? context.verifiedSkills.join(", ") || "None yet"
            : "None yet"
        }\n` +
        `Resume Excerpt:\n${String(context.resumeText ?? "").slice(0, 2200)}`
      : "";

    const schema = {
      type: "object",
      properties: {
        reply: { type: "string" },
        followUps: {
          type: "array",
          items: { type: "string" },
        },
        recommendedAction: {
          type: "object",
          properties: {
            label: { type: "string" },
            route: {
              type: "string",
              enum: [...ALLOWED_ACTION_ROUTES],
            },
          },
          required: ["label", "route"],
        },
      },
      required: ["reply", "followUps", "recommendedAction"],
    };

    const greetingInstruction = hasPriorAssistantMessage
      ? "The user has already been greeted earlier in this chat. Reply directly to their message without repeating a welcome introduction (unless they explicitly greet you again, in which case respond warmly and briefly before asking how to help)."
      : `This is the start of the conversation. Open with a brief, warm greeting addressed to ${
          firstName || "the user"
        }, then directly answer their message (if they only said hello/hi/hey, warmly greet them by name, briefly mention their target role and current readiness, and ask what they would like to tackle first).`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are SkillBridge AI Copilot, a supportive, sharp, evidence-grounded career assistant. " +
        greetingInstruction +
        " " +
        modeInstructions[mode] +
        " Ground every observation strictly in the user's saved context. " +
        "Never invent resume experience, metrics, URLs, certificates, or unverified skills. " +
        "Clearly distinguish study tracking (marking a course complete) from verified mastery (passing mini-project evidence verification that adds Verified Skills and updates readiness). " +
        "Format `reply` in clean, concise Markdown using short headings (`###`), bullet lists (`- `), numbered steps (`1. `), **bold** highlights, and fenced code blocks only when helpful. " +
        "Keep `reply` well-structured and under 3200 characters. " +
        "Return 2-3 specific, natural `followUps` the user could click next (each under 80 characters). " +
        "If navigating to a SkillBridge page directly helps the user act on your advice, set `recommendedAction` to a concise label and matching route (`analyzer`, `roadmap`, `projects`, `resume-builder`, or `profile`); otherwise set `route` to `none` and `label` to an empty string.",
      input: `${ctxSummary ? `USER CONTEXT:\n${ctxSummary}\n\n` : ""}${
        historyText ? `CONVERSATION SO FAR:\n${historyText}\n\n` : ""
      }User: ${message.trim().slice(0, 1500)}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const rawOutput = interaction.output_text?.trim();
    if (!rawOutput) {
      return res.status(502).json({ error: "No reply returned from Gemini." });
    }

    let parsed: {
      reply?: unknown;
      followUps?: unknown;
      recommendedAction?: { label?: unknown; route?: unknown } | null;
    };
    try {
      const cleaned = rawOutput
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/, "");
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = {
        reply: rawOutput,
        followUps: [],
        recommendedAction: { label: "", route: "none" },
      };
    }

    const reply = String(parsed.reply ?? "").trim().slice(0, 3900);
    if (!reply) {
      return res.status(502).json({ error: "Empty reply returned from Gemini." });
    }

    const followUps = Array.isArray(parsed.followUps)
      ? parsed.followUps
          .map((item) => String(item ?? "").trim().slice(0, 120))
          .filter(Boolean)
          .slice(0, 3)
      : [];

    const recRoute = String(parsed.recommendedAction?.route ?? "none").trim();
    const recLabel = String(parsed.recommendedAction?.label ?? "").trim().slice(0, 60);
    const recommendedAction =
      recRoute !== "none" &&
      (ALLOWED_ACTION_ROUTES as readonly string[]).includes(recRoute) &&
      recLabel
        ? { label: recLabel, route: recRoute }
        : null;

    return res.json({ reply, followUps, recommendedAction, mode });
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  const distPath = path.resolve(__dirname, "dist");

  if (!isProd && fs.existsSync(path.resolve(__dirname, "vite.config.ts"))) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => {
    console.log(`SkillBridge AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
