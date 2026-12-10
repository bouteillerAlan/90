import type { CSSProperties, JSX } from "react";

type tSeparator = {
  height?: number;
  /** size of one checker square in pixels */
  checker?: number;
  className?: string;
  style?: CSSProperties;
}

// solid band then checkered transition toward the next color, the last one fades into the background
const colors = [
  ["var(--peach)", "var(--yellow)"],
  ["var(--yellow)", "var(--orange)"],
  ["var(--orange)", "var(--red)"],
  ["var(--red)", "transparent"],
];

/**
 * Render a decorative bar going from peach to red through solid and checkered bands
 * @param props Height, checker size and extra styling
 * @returns The separator
 */
function Separator(props: tSeparator): JSX.Element {
  const checker = props.checker ?? 4;
  return (
    <div
      className={props.className}
      aria-hidden="true"
      style={{ display: "flex", height: props.height ?? 14, ...props.style }}
    >
      {colors.map(([from, to]) => [
        <span key={`${from}-solid`} style={{ flex: 1, background: from }}/>,
        <span
          key={`${from}-checker`}
          style={{
            flex: 1,
            backgroundImage: `repeating-conic-gradient(${from} 0 25%, ${to} 0 50%)`,
            backgroundSize: `${checker * 2}px ${checker * 2}px`,
          }}
        />,
      ])}
    </div>
  )
}

export default Separator;
