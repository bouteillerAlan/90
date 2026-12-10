import Title from "./title";

const releases = [
  {
    project: "tape",
    tag: "v4.0.3",
    name: "🎨 The overall release!",
    date: "2026-08-30",
    link: "https://github.com/results-may-vary-org/tape/releases/tag/v4.0.3"
  },
  {
    project: "blurredwallpaper",
    tag: "v3.6.0",
    name: "🏃‍♂️ The dynamic release!",
    date: "2026-08-09",
    link: "https://github.com/bouteillerAlan/blurredwallpaper/releases/tag/v3.6.0"
  },
  {
    project: "ttydal",
    tag: "v1.6.1",
    name: "🍎 The Mac fix release!",
    date: "2026-05-16",
    link: "https://github.com/results-may-vary-org/ttydal/releases/tag/v1.6.1"
  },
  {
    project: "tape",
    tag: "v3.7.3",
    name: "✨ Fixed version release",
    date: "2026-05-05",
    link: "https://github.com/results-may-vary-org/tape/releases/tag/v3.7.3"
  },
  {
    project: "blurredwallpaper",
    tag: "v3.5.2",
    name: "🖇️ The correct link release",
    date: "2026-04-29",
    link: "https://github.com/bouteillerAlan/blurredwallpaper/releases/tag/v3.5.2"
  }
]

/**
 * Render the five latest GitHub releases across the listed projects
 * @returns The releases section
 */
export default function Releases() {
  return (
    <section id="releases">
      <Title text="sort -r ~/projects/releases.log | head -n 5"/>
      <ul className="terminal-output terminal-log">
        {releases.map((release) => (
          <li key={release.link}>
            <time className="terminal-muted" dateTime={release.date}>{release.date}</time>
            <span className="terminal-owner">[RELEASE]</span>
            <a className="terminal-link" href={release.link} target="_blank" rel="noreferrer noopener">
              {release.project} {release.tag} - {release.name}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
