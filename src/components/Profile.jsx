import React, { useState, useEffect } from 'react';
import { Card, Row, Col, Badge, ProgressBar, Button, Spinner, Alert } from 'react-bootstrap';
import { LinkContainer } from 'react-router-bootstrap';
import { useAuth } from '../context/AuthContext';

export default function Profile() {
    const { currentUser } = useAuth();
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!currentUser) {
            setLoading(false);
            return;
        }

        fetch(`/api/users/${currentUser.id}`)
            .then((res) => res.json())
            .then((data) => {
                setProfile(data);
                setLoading(false);
            })
            .catch(() => setLoading(false));
    }, [currentUser]);

    if (!currentUser) {
        return (
            <Alert variant="warning" className="my-4">
                You are currently signed out. <LinkContainer to="/login"><Alert.Link>Sign in here</Alert.Link></LinkContainer> to view your portfolio.
            </Alert>
        );
    }

    if (loading) return <div className="text-center py-5"><Spinner animation="border" /></div>;

    return (
        <div>
            <Card className="shadow-sm border-0 mb-4 bg-light">
                <Card.Body className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
                    <div>
                        <h2 className="mb-1">{profile?.username}</h2>
                        <p className="text-muted mb-2">{profile?.email}</p>
                        <p className="mb-0">{profile?.bio || 'No bio added yet.'}</p>
                    </div>
                    <LinkContainer to="/settings">
                        <Button variant="outline-secondary" size="sm">Edit Profile & Settings</Button>
                    </LinkContainer>
                </Card.Body>
            </Card>

            <h4 className="mb-3">My Build Logs ({profile?.posts?.length || 0})</h4>
            {profile?.posts?.length === 0 ? (
                <Alert variant="info">You haven't published any build logs yet.</Alert>
            ) : (
                <Row xs={1} md={2} lg={3} className="g-4">
                    {profile?.posts?.map((post) => (
                        <Col key={post.id}>
                            <Card className="h-100 shadow-sm border-0">
                                <Card.Body className="d-flex flex-column">
                                    <div className="d-flex justify-content-between mb-2">
                                        <Badge bg="secondary">{post.hub_name}</Badge>
                                        <small className="text-muted">{new Date(post.created_at).toLocaleDateString()}</small>
                                    </div>
                                    <Card.Title className="fs-5">{post.title}</Card.Title>
                                    <Card.Text className="text-truncate flex-grow-1">{post.content}</Card.Text>
                                    <ProgressBar now={post.completion_pct} label={`${post.completion_pct}%`} className="my-2" />
                                    <LinkContainer to={`/posts/${post.id}`} className="mt-2">
                                        <Button variant="outline-primary" size="sm">Open Build Log</Button>
                                    </LinkContainer>
                                </Card.Body>
                            </Card>
                        </Col>
                    ))}
                </Row>
            )}
        </div>
    );
}