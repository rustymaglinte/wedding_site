import React from "react";
import "../styles.css";
import { Col, Container, Row } from "react-bootstrap";

function Story() {
    return (
        <Container className="story-container">
            <Row>
                <Col lg={6}>
                    <h1>Where it all began...</h1>
                    <p className="story">
                        It all began on June 2, 2020.
                        I was my bestfriend Sophie's maid of honor and he was Ben's best man.
                        He just kept on eyeing me like food at the reception.
                        Then he eventually asked for my number afterwards.
                        Everything else is history. 😁
                    </p>
                </Col>
                <Col lg={6} className="d-flex justify-content-center align-items-center" id="story">
                    <img className="story" src="../images/maids and grooms.webp" alt="Bestfriend's Wedding"></img>
                </Col>
            </Row>
            <Row>
                <Col lg={3} className="d-flex justify-content-center align-items-center">
                    <img className="proposal" src="../images/beach proposal.jpg" alt="Beach Proposal"></img>

                </Col>
                <Col lg={3} className="d-flex justify-content-center align-items-center">
                    <h5>I said YES to forever!</h5>
                </Col>
                <Col lg={6}>

                </Col>
            </Row>
        </Container>
    );
}

export default Story;