import { useEffect, useState } from "react";
import ProgressBar from "./components/progressBar"
import Menu from "./components/menu";
import Header from "./components/header";
import Intro from "./components/intro";
import Separator from "./components/separator";
import GarageScene from "./components/garage/garageScene";
import Project from "./components/project";
import Blog from "./components/blog";
import Releases from "./components/releases";
import History from "./components/history";
import Footer from "./components/footer";
import Contact from "./components/contact";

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
        style={{ width: "100%", top: 0, position: "fixed", zIndex: 10 }}
      />
      <div className="container">
        <Menu/>
        <Header/>
        <Intro/>
        <Separator/>
        <div className="garage">
          <GarageScene/>
        </div>
        <Project/>
        <Blog/>
        <Releases/>
        <History/>
        <Contact/>
        <Separator/>
        <Footer/>
      </div>
    </div>
  )
}

export default App;
