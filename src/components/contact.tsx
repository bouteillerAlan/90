import Title from "./title";

/**
 * Render the contact section
 * @returns The contact heading, message, and email link
 */
export default function Contact() {
  return (
    <section id="contact">
      <Title text={'mail -s "hello" a2n'}/>
      <p className="subtitle">Got a project, a question about one of my tools, or just want to say hi?</p>
      <div className="terminal-output terminal-log">
        <a className="terminal-link" href="mailto:hi@a2n.dev">hi@a2n.dev</a>
      </div>
    </section>
  )
}
