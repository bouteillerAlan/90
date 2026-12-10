import { useEffect, useRef, useState, type RefObject } from "react";
import ProgressBar from "./components/progressBar"
import Menu from "./components/menu";
import Header from "./components/header";
import StackCards from "./components/stackCards";
import Intro from "./components/intro";

function App() {
  const [spyStep, setSpyStep] = useState<number>(0);

  function spyScroll() {
    const elem = document.scrollingElement;
    if (elem) {
      const cur = elem.scrollTop;
      const max = elem.scrollHeight - elem.clientHeight;
      const prc = (cur / max) * 100;
      setSpyStep(prc);
    }
  }

  useEffect(() => {
    document.addEventListener("scroll", () => spyScroll());
    return () => {
      document.removeEventListener("scroll", () => spyScroll());
    }
  }, [])

  return (
    <div>
      <ProgressBar
        step={spyStep}
        style={{ width: "100%", top: 0, position: "fixed" }}
      />
      <div className="container">
        <Menu/>
        <Header/>
        <Intro/>
        <StackCards/>
      </div>
    </div>
  )
}

export default App;
