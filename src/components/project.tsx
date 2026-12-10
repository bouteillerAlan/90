import Title from "./title";

const projects = [
  {
    name: "archupdate",
    stars: 62,
    date: "1991-08-25",
    event: "Linus Torvalds announces the project that will become Linux on the comp.os.minix newsgroup.",
    link: "https://github.com/bouteillerAlan/archupdate"
  },
  {
    name: "blurredwallpaper",
    stars: 116,
    date: "1991-08-06",
    event: "Tim Berners-Lee publicly announces the World Wide Web on the alt.hypertext newsgroup.",
    link: "https://github.com/bouteillerAlan/blurredwallpaper"
  },
  {
    name: "dockolor",
    stars: 6,
    date: "1984-01-24",
    event: "Apple releases the Macintosh, helping popularize the graphical user interface and mouse.",
    link: "https://github.com/bouteillerAlan/dockolor"
  },
  {
    name: "tape",
    stars: 6,
    date: "1969-10-29",
    event: "The first ARPANET message is sent between UCLA and the Stanford Research Institute.",
    link: "https://github.com/results-may-vary-org/tape"
  },
  {
    name: "ttydal",
    stars: 21,
    date: "1983-01-01",
    event: "ARPANET switches to TCP/IP, a foundational milestone for the modern Internet.",
    link: "https://github.com/results-may-vary-org/ttydal"
  },
  {
    name: "more on github",
    stars: null,
    date: "1983-09-27",
    event: "Richard Stallman announces the GNU project to build a fully free operating system.",
    link: "https://github.com/bouteillerAlan"
  }
]

/**
 * Render projects as a terminal directory listing
 * @returns The project section
 */
export default function Project() {
  return (
    <section id="project">
      <Title text="ls -l ~/projects"/>
      <div className="terminal-output terminal-scroll" tabIndex={0} aria-label="Project directory listing">
        <table className="terminal-files">
          <thead>
            <tr>
              <th scope="col">Permissions</th>
              <th scope="col">Size</th>
              <th scope="col">User</th>
              <th scope="col">Date Modified</th>
              <th scope="col">Name</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((project) => (
              <tr key={project.link}>
                <td className="terminal-permissions">drwxr-xr-x</td>
                <td className="terminal-owner">{project.stars === null ? "—" : `${project.stars}`}</td>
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
