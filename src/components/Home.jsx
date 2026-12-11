import React from "react";
import NavBar from "./NavBar";
import Content from "./Content";

function Home() {
  return (
    <div  className="home-container" id="home">
      <NavBar />
      <Content />
    </div>
  )
}

export default Home;
