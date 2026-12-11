import React from "react";
import "../styles.css";
import { Col, Container, Row  } from "react-bootstrap";

function Guest() {
    return (
        <Container className="guest-container" id="guest">
            <Row>
                <Col className="d-flex justify-content-center align-items-center">
                <img className="sunflower" src="../images/Sunflower.webp" alt="Sunflower"></img>
                </Col>
            </Row>
            <Row>
                <Col className="d-flex justify-content-center align-items-center">
                <h1 className="guest-title">To Stand as Principal Witnesses to our Vows</h1>
                </Col>
            </Row>
            <Row>
                <Col lg={6}>
                <h5 className="guest-name">Mr. Leonardo Carpio</h5>
                <h5 className="guest-name">Mr. Will Blacksmith</h5>              
                </Col>
                <Col lg={6}>
                <h5 className="guest-name">Mrs. Kate Carpio</h5>
                <h5 className="guest-name">Mrs. Jada Blacksmith</h5>
                </Col>
            </Row>
            <Row>
                <Col className="d-flex justify-content-center align-items-center">
                <h1 className="guest-title">To Assist us in our Needs</h1>
                </Col>
            </Row>
            <Row>
                <Col lg={6}>
                <h5 className="guest-name">Mr. Matt Dymon</h5>
                <h5 className="guest-name">Mr. Cris Fret</h5>
                <h5 className="guest-name">Mr. Robert Soapy, Jr.</h5>
                </Col>
                <Col lg={6}>
                <h5 className="guest-name">Ms. Emily Blur</h5>
                <h5 className="guest-name">Ms. Amanda Fried</h5>
                <h5 className="guest-name">Ms. Zoe Albana</h5>
                </Col>
            </Row>
            <Row>
                <Col className="d-flex justify-content-center align-items-center">
                <h1 className="guest-title">To Guide us in our Way Ahead</h1>
                </Col>
            </Row>
            <Row>
                <Col lg={6}>
                <h5 className="guest-name">Jimmel Camel</h5>
                <h5 className="guest-name">Stephen Albert</h5>
                </Col>
                <Col lg={6}>
                <h5 className="guest-name">Kate Islet</h5>
                <h5 className="guest-name">Scarlet Honson</h5>
                </Col>
            </Row>
            <Row>
                <Col className="d-flex justify-content-center align-items-center">
                <h1 className="guest-title">To Carry our Symbol of Love</h1>
                </Col>
            </Row>
            <Row>
            <Col className="d-flex justify-content-center align-items-center">
                <h5 className="guest-name">Michael Jason</h5>
                </Col>
            </Row>
            <Row>
                <Col className="d-flex justify-content-center align-items-center">
                <h1 className="guest-title">To Carry our Symbol of Treasures</h1>
                </Col>
            </Row>
            <Row>
            <Col className="d-flex justify-content-center align-items-center">
                <h5 className="guest-name">Celine Crayon</h5>
                </Col>
            </Row>
            <Row>
                <Col className="d-flex justify-content-center align-items-center">
                <h1 className="guest-title">To Carry our Symbol of Faith</h1>
                </Col>
            </Row>
            <Row>
            <Col className="d-flex justify-content-center align-items-center">
                <h5 className="guest-name">Sylvester Talon</h5>
                </Col>
            </Row>
        </Container>
    );
}

export default Guest;