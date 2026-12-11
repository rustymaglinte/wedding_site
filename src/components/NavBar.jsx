import React from "react";
import "../styles.css";
import Container from 'react-bootstrap/Container';
import Nav from 'react-bootstrap/Nav';
import Navbar from 'react-bootstrap/Navbar';
import { Button } from "react-bootstrap";

function NavBar() {
    return (
        <Navbar collapseOnSelect expand="md" variant="dark">
            <Container fluid className="nav-container">

                <Navbar.Toggle aria-controls="responsive-navbar-nav" />
                <Navbar.Collapse id="responsive-navbar-nav">
                    <Nav>
                        <Nav.Link className="nav-content" href="#home">Home</Nav.Link>
                        <Nav.Link className="nav-content" href="#story">Our Story</Nav.Link>
                        <Nav.Link className="nav-content" href="#guest">Sponsors and Guests</Nav.Link>
                    </Nav>
                    <Nav className="me-auto"></Nav>
                    <Nav.Link className="nav-button d-flex justify-content-center align-items-center" size="lg" href="#rsvp">RSVP</Nav.Link>
                </Navbar.Collapse>

            </Container>
        </Navbar>
    );
}

export default NavBar;