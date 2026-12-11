import Title from "./title";

const releases = [
  {
    status: "WEB",
    name: "The colored one",
    description: "I wanted a colored and 'happy' one",
    link: "https://v5.alanbouteiller.pm/"
  },
  {
    status: "AWARDED",
    name: "The awarded one",
    description: "Awwwards Honorable Mention",
    link: "https://v4.alanbouteiller.pm/"
  },
  {
    status: "WEB",
    name: "The side project one",
    description: "Hover the links",
    link: "https://rmv.a2n.dev/"
  },
  {
    status: "ARCHIVE",
    name: "The broken one",
    description: "The alanbouteiller.dev era",
    link: "https://web.archive.org/web/20210713064251/https://alanbouteiller.dev/"
  },
  {
    status: "ARCHIVE",
    name: "The temporary one",
    description: "A placeholder long time ago",
    link: "https://web.archive.org/web/20200929193437/https://alanbouteiller.dev/"
  },
  {
    status: "ARCHIVE",
    name: "The console one",
    description: "The coffeecode.fr terminal",
    link: "https://web.archive.org/web/20190106231953/http://www.coffeecode.fr/"
  },
  {
    status: "ARCHIVE",
    name: "The first one online",
    description: "Still online (kind of)",
    link: "https://web.archive.org/web/20170911234652/http://coffeecode.fr/"
  }
]

export default function History() {
  return (
    <section id="history">
      <Title text="cat ~/history/website.log"/>
      <p className="subtitle">Some iteration of my website, somewhat preserved. Maybe embarrassing, but all have been instructive.</p>
      <ul className="terminal-output terminal-history">
        {releases.map((release) => (
          <li key={release.link}>
            <span className="terminal-owner">[{release.status}]</span>
            <a className="terminal-link" href={release.link} target="_blank" rel="noreferrer noopener">
              {release.name}
            </a>
            <span className="terminal-muted">{release.description}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
