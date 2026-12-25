export function BrandMark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#0F1322" />
      <rect
        x="0.5"
        y="0.5"
        width="35"
        height="35"
        rx="8.5"
        stroke="url(#db_stroke)"
        strokeOpacity="0.65"
      />
      <path
        d="M11 10.5H18.2C22.4 10.5 25.5 13.5 25.5 18C25.5 22.5 22.4 25.5 18.2 25.5H11V10.5Z"
        stroke="url(#db_main)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M15.2 15.2L19.6 18L15.2 20.8V15.2Z"
        fill="url(#db_main)"
      />
      <defs>
        <linearGradient id="db_main" x1="11" y1="10" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id="db_stroke" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
    </svg>
  );
}
