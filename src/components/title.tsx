export default function Title(props: { text: string } ) {
  return <h2 className="title"><span className="title-head">a2n@home λ </span><span className="title-tail">{props.text}</span></h2>
}

