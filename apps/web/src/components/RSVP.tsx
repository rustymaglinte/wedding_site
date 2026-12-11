import { useState, type FormEvent } from 'react';
import { Col, Container, Row } from 'react-bootstrap';

/**
 * Interim RSVP form. All fields now live inside a single <form>, submission no
 * longer reloads the page, and labels are properly associated with inputs.
 * Persistence (POST to the API with an invite code) arrives in Phase 1/2.
 */
export default function RSVP() {
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // TODO(phase-2): send FormData to POST /api/public/:slug/rsvp
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <section id="rsvp">
        <Container className="new-content d-flex justify-content-center align-items-center">
          <h1 role="status">Thank you very much!</h1>
        </Container>
      </section>
    );
  }

  return (
    <section id="rsvp">
      <form className="container rsvp-container" onSubmit={handleSubmit}>
        <Row>
          <Col className="d-flex justify-content-center align-items-center">
            <h2>Angelina and Brad&apos;s Wedding</h2>
          </Col>
        </Row>

        <Row className="rsvp-title">
          <Col>
            <h4>Name</h4>
          </Col>
        </Row>
        <Row>
          <Col lg={6}>
            <label htmlFor="rsvp-first-name" className="visually-hidden">
              First name
            </label>
            <input
              id="rsvp-first-name"
              name="firstName"
              placeholder="First Name"
              type="text"
              autoComplete="given-name"
              required
            />
          </Col>
          <Col lg={6}>
            <label htmlFor="rsvp-last-name" className="visually-hidden">
              Last name
            </label>
            <input
              id="rsvp-last-name"
              name="lastName"
              placeholder="Last Name"
              type="text"
              autoComplete="family-name"
              required
            />
          </Col>
        </Row>

        <Row className="rsvp-title">
          <Col>
            <label htmlFor="rsvp-email">
              <h4>Email</h4>
            </label>
          </Col>
        </Row>
        <Row>
          <Col>
            <input id="rsvp-email" name="email" type="email" autoComplete="email" required />
          </Col>
        </Row>

        <fieldset>
          <Row className="rsvp-title">
            <Col>
              <legend>
                <h4>Will you attend?</h4>
              </legend>
            </Col>
          </Row>
          <Row>
            <Col>
              <input type="radio" id="rsvp-yes" name="attending" value="yes" required />
              <label htmlFor="rsvp-yes">Yes</label>
              <br />
              <input type="radio" id="rsvp-no" name="attending" value="no" />
              <label htmlFor="rsvp-no">No</label>
            </Col>
          </Row>
        </fieldset>

        <Row className="rsvp-title">
          <Col>
            <label htmlFor="rsvp-plus-one">
              <h4>Name of your plus one</h4>
            </label>
          </Col>
        </Row>
        <Row>
          <Col>
            <input id="rsvp-plus-one" name="plusOneName" type="text" />
          </Col>
        </Row>

        <Row className="rsvp-title">
          <Col>
            <label htmlFor="rsvp-allergies">
              <h4>Any food allergies?</h4>
            </label>
          </Col>
        </Row>
        <Row>
          <Col>
            <input id="rsvp-allergies" name="dietaryNotes" type="text" />
          </Col>
        </Row>

        <Row className="rsvp-title">
          <Col>
            <label htmlFor="rsvp-message">
              <h4>Questions and comments</h4>
            </label>
          </Col>
        </Row>
        <Row>
          <Col>
            <textarea id="rsvp-message" name="message" rows={4} />
          </Col>
        </Row>

        <button type="submit" className="submit-button">
          Submit
        </button>
      </form>
    </section>
  );
}
