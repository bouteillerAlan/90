import Title from "./title";

const posts = [
  {
    date: "2026-08-11",
    name: "Debugging JS/TS from Neovim: JS/TS, the NestJS special & the React Native drama queen",
    link: "https://dev.to/a2nof/debugging-jsts-from-neovim-jsts-the-nestjs-special-the-react-native-drama-queen-27fa"
  },
  {
    date: "2026-06-13",
    name: "Recovering a deleted git branch without crying too much",
    link: "https://dev.to/a2nof/recovering-a-deleted-git-branch-without-crying-too-much-41g4"
  },
  {
    date: "2026-06-10",
    name: "Maybe you should use Set()",
    link: "https://dev.to/a2nof/maybe-you-should-use-set-1j5n"
  }
]

/**
 * Render the latest articles as chronological log entries
 * @returns The blog section
 */
export default function Blog() {
  return (
    <section id="blog">
      <Title text="tail -n 3 ~/blog/posts.log"/>
      <ul className="terminal-output terminal-log">
        {[...posts].reverse().map((post) => (
          <li key={post.link}>
            <time className="terminal-muted" dateTime={post.date}>{post.date}</time>
            <span className="terminal-owner">[POST]</span>
            <a className="terminal-link" href={post.link} target="_blank" rel="noreferrer noopener">
              {post.name}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
