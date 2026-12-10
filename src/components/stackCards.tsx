import Card from "./card";

export default function StackCards() {
  return (
    <div>
      <h2>Poke around</h2>
      <div className="card-stack">
        {[1,2,3,4].map((e) => (
          <Card>
            <h3>Projects</h3>
            <p>o</p>
          </Card>
        ))}
      </div>
    </div>
  )
}

