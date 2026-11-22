import React, { useState } from 'react';
import { Form, Button, Card, Alert, Container } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login() {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [isRegistering, setIsRegistering] = useState(false);
    const [error, setError] = useState(null);
    const { loginUser } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);

        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email: isRegistering ? email : '' })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Authentication failed');

            loginUser(data);
            navigate('/profile');
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <Container className="py-4" style={{ maxWidth: '480px' }}>
            <Card className="shadow-sm border-0">
                <Card.Body className="p-4">
                    <h3 className="mb-3">{isRegistering ? 'Create Crafter Account' : 'Sign In'}</h3>
                    {error && <Alert variant="danger">{error}</Alert>}

                    <Form onSubmit={handleSubmit}>
                        <Form.Group className="mb-3">
                            <Form.Label>Username</Form.Label>
                            <Form.Control
                                type="text"
                                placeholder="e.g., MakerOne"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                required
                            />
                        </Form.Group>

                        {isRegistering && (
                            <Form.Group className="mb-3">
                                <Form.Label>Email Address</Form.Label>
                                <Form.Control
                                    type="email"
                                    placeholder="crafter@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                />
                            </Form.Group>
                        )}

                        <Button type="submit" variant="primary" className="w-100 mb-3">
                            {isRegistering ? 'Register & Sign In' : 'Sign In'}
                        </Button>
                    </Form>

                    <div className="text-center">
                        <Button variant="link" size="sm" onClick={() => { setIsRegistering(!isRegistering); setError(null); }}>
                            {isRegistering ? 'Already have an account? Sign In' : 'New crafter? Create an account'}
                        </Button>
                    </div>
                </Card.Body>
            </Card>
        </Container>
    );
}