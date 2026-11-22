import React, { useState } from 'react';
import { Form, Button, Card, Alert } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Settings() {
    const { currentUser, loginUser, logoutUser } = useAuth();
    const navigate = useNavigate();

    const [username, setUsername] = useState(currentUser?.username || '');
    const [email, setEmail] = useState(currentUser?.email || '');
    const [bio, setBio] = useState(currentUser?.bio || '');
    const [status, setStatus] = useState(null);

    if (!currentUser) {
        return <Alert variant="warning">Please sign in to manage account settings.</Alert>;
    }

    const handleSave = async (e) => {
        e.preventDefault();
        setStatus(null);

        try {
            const res = await fetch(`/api/users/${currentUser.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, bio })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Update failed');

            loginUser(data);
            setStatus({ type: 'success', text: 'Account settings saved!' });
        } catch (err) {
            setStatus({ type: 'danger', text: err.message });
        }
    };

    const handleLogout = () => {
        logoutUser();
        navigate('/login');
    };

    return (
        <div style={{ maxWidth: '600px' }} className="mx-auto">
            <h2 className="mb-3">Account Settings</h2>
            {status && <Alert variant={status.type}>{status.text}</Alert>}

            <Card className="shadow-sm border-0 mb-4">
                <Card.Body>
                    <Form onSubmit={handleSave}>
                        <Form.Group className="mb-3">
                            <Form.Label>Display Username</Form.Label>
                            <Form.Control type="text" value={username} onChange={(e) => setUsername(e.target.value)} required />
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label>Email Address</Form.Label>
                            <Form.Control type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label>Crafter Bio</Form.Label>
                            <Form.Control as="textarea" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
                        </Form.Group>

                        <div className="d-flex justify-content-between">
                            <Button type="submit" variant="primary">Save Changes</Button>
                            <Button type="button" variant="outline-danger" onClick={handleLogout}>Sign Out</Button>
                        </div>
                    </Form>
                </Card.Body>
            </Card>
        </div>
    );
}