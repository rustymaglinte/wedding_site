import React from "react";
import "../styles.css";
import { Col, Container, Row } from "react-bootstrap";
import { useState } from "react";

function RSVP() {
    const rsvpContent = (<Container className="rsvp-container">
        <Row>
            <Col className="d-flex justify-content-center align-items-center">
                <h2>Angelina and Brad's Wedding</h2>
            </Col>
        </Row>
        <Row className="rsvp-title">
            <Col>
                <h4>Name</h4>
            </Col>
        </Row>
        <Row>
            <Col lg={6}>
                <input placeholder="First Name" type="text"></input>
            </Col>
            <Col lg={6}>
                <input placeholder="Last Name" type="text"></input>
            </Col>
        </Row>
        <Row className="rsvp-title">
            <Col>
                <h4>Email</h4>
            </Col>
        </Row>
        <Row>
            <Col>
                <input type="email"></input>
            </Col>
        </Row>
        <Row className="rsvp-title">
            <Col>
                <h4>Will you attend?</h4>
            </Col>
        </Row>
        <Row>
            <Col>
                <input type="radio" id="Yes" name="choice" />
                <label for="Yes">Yes</label><br />
                <input type="radio" id="No" name="choice" />
                <label for="No">No</label>
            </Col>
        </Row>
        <Row className="rsvp-title">
            <Col>
                <h4>Name of your plus one</h4>
            </Col>
        </Row>
        <Row>
            <Col>
                <input type="text"></input>
            </Col>
        </Row>
        <Row className="rsvp-title">
            <Col>
                <h4>Any foor allergy?</h4>
            </Col>
        </Row>
        <Row>
            <Col>
                <input type="text"></input>
            </Col>
        </Row>

        <Row className="rsvp-title">
            <Col>
                <h4>Questions and comments</h4>
            </Col>
        </Row>
        <Row>
            <Col>
                <textarea type="text"></textarea>
            </Col>
        </Row>
        <form onSubmit={handleSubmit}>
            <input type="submit" value="Submit" className="submit-button" />
        </form>
    </Container>);

    const newContent =
        (<Container className="new-content d-flex justify-content-center align-items-center">
            <h1>Thank you very much!</h1>
        </Container>);

    const [content, setContent] = useState(rsvpContent);

    function handleSubmit() {
        setContent(newContent);
    }

    return (
        <div id="rsvp">
            {content}
        </div>
    );
}

export default RSVP;