interface BrandLogoProps {
  size?: number;
}

export function BrandLogo({ size = 28 }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="#EEF2FF" />
      <path
        d="M7 21C9.5 14 13 11 16 11C19 11 22.5 14 25 21"
        stroke="#4F46E5"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="7" cy="21" r="2.5" fill="#4F46E5" />
      <circle cx="25" cy="21" r="2.5" fill="#10B981" />
      <path
        d="M16 5L17.2 8.2L20.4 9.4L17.2 10.6L16 13.8L14.8 10.6L11.6 9.4L14.8 8.2L16 5Z"
        fill="#4F46E5"
      />
    </svg>
  );
}
