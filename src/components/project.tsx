import Title from "./title";

const projects = [
  {
    name: "archupdate",
    stars: 62,
    date: "1991-08-25",
    event: "Linus Torvalds announces the project that will become Linux on the comp.os.minix newsgroup.",
    link: "https://github.com/bouteillerAlan/archupdate",
    desc: "KDE widget to see your arch update"
  },
  {
    name: "blurredwallpaper",
    stars: 116,
    date: "1991-08-06",
    event: "Tim Berners-Lee publicly announces the World Wide Web on the alt.hypertext newsgroup.",
    link: "https://github.com/bouteillerAlan/blurredwallpaper",
    desc: "KDE blurred wallpaper when a window is active"
  },
  {
    name: "dockolor",
    stars: 6,
    date: "1984-01-24",
    event: "Apple releases the Macintosh, helping popularize the graphical user interface and mouse.",
    link: "https://github.com/bouteillerAlan/dockolor",
    desc: "color status is faster than reading"
  },
  {
    name: "miel",
    stars: 1,
    date: "1995-05-23",
    event: "Sun Microsystems publicly announces Java at the SunWorld conference.",
    link: "https://github.com/bouteillerAlan/miel",
    desc: "nvim, gtklock, omz personal theme and animation"
  },
  {
    name: "postier",
    stars: 6,
    date: "1998-03-20",
    event: "Daniel Stenberg releases the first version of curl, a command-line tool for transferring data with URLs.",
    link: "https://postier.a2n.dev/",
    desc: "no bloat http client"
  },
  {
    name: "tape",
    stars: 6,
    date: "1969-10-29",
    event: "The first ARPANET message is sent between UCLA and the Stanford Research Institute.",
    link: "https://tape.a2n.dev/",
    desc: "just note, encrypted if needed"
  },
  {
    name: "ttydal",
    stars: 21,
    date: "1983-01-01",
    event: "ARPANET switches to TCP/IP, a foundational milestone for the modern Internet.",
    link: "https://github.com/results-may-vary-org/ttydal",
    desc: "TUI for Tidal music player"
  },
  {
    name: "more on github",
    stars: null,
    date: "1983-09-27",
    event: "Richard Stallman announces the GNU project to build a fully free operating system.",
    link: "https://github.com/bouteillerAlan",
  }
].sort((a, b) => (b.stars ?? -1) - (a.stars ?? -1))

/**
 * Render projects as a terminal directory listing
 * @returns The project section
 */
export default function Project() {
  return (
    <section id="project">
      <Title text="ls -lS ~/projects"/>
      <div className="terminal-output terminal-scroll" tabIndex={0} aria-label="Project directory listing">
        <table className="terminal-files">
          <thead>
            <tr>
              <th scope="col">Permissions</th>
              <th scope="col">Size</th>
              <th scope="col">User</th>
              <th scope="col">Date Modified</th>
              <th scope="col">Name</th>
              <th scope="col">Desc</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((project) => (
              <tr key={project.link}>
                <td className="terminal-permissions">drwxr-xr-x</td>
                <td className="terminal-owner">{project.stars === null ? "-" : `${project.stars}`}</td>
                <td className="terminal-owner">a2n</td>
                <td className="terminal-muted">
                  <time className="terminal-date" dateTime={project.date} title={project.event}>
                    {new Date(project.date).toLocaleDateString("en-US", {
                      day: "2-digit", month: "short", year: "numeric", timeZone: "UTC"
                    })}
                  </time>
                </td>
                <td>
                  <a className="terminal-link" href={project.link} target="_blank" rel="noreferrer noopener">
                    <span aria-hidden="true"></span>{project.name}/
                  </a>
                </td>
                <td className="terminal-permissions">{project.desc ?? "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
