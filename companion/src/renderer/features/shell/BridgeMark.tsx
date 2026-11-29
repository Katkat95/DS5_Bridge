/** The SenseBridge mark: rounded tile with DualSense silhouette + wireless bridge arc. */
export function BridgeMark() {
  return (
    <svg className="bridge-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        rx="8"
        fill="rgba(124, 58, 237, 0.16)"
        stroke="var(--bridge-mark-primary)"
        strokeWidth="1.5"
      />
      <path
        d="M8.8 22c-1.4 0-2.5-1.1-2.5-2.7 0-2.4 1-5.8 2.7-7.5C10.2 10.6 11.6 10.2 13.2 10.2h5.6c1.6 0 3 .4 4.2 1.6 1.7 1.7 2.7 5.1 2.7 7.5 0 1.6-1.1 2.7-2.5 2.7-1 0-1.8-.5-2.5-1.6l-1.2-1.7c-.4-.5-.9-.8-1.6-.8h-3.8c-.7 0-1.2.3-1.6.8l-1.2 1.7C10.6 21.5 9.8 22 8.8 22Z"
        fill="none"
        stroke="var(--bridge-mark-primary)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M10.8 14.5h2.2M11.9 13.4v2.2"
        stroke="var(--bridge-mark-secondary)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="20.1" cy="14.5" r="1.25" fill="var(--bridge-mark-secondary)" />
      <path
        d="M12.6 7.4a5.8 5.8 0 0 1 6.8 0"
        fill="none"
        stroke="var(--bridge-mark-secondary)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
