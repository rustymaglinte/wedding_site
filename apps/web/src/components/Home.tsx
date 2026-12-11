import NavBar from './NavBar';
import Content from './Content';

export default function Home() {
  return (
    <section className="home-container" id="home">
      <NavBar />
      <Content />
    </section>
  );
}
