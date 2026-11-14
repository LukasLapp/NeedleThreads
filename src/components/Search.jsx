import React, { useState, useEffect } from 'react';
import { Form, Row, Col, Button, Card, Badge, ProgressBar, Alert, Spinner } from 'react-bootstrap';
import { LinkContainer } from 'react-router-bootstrap';

export default function Search() {
    const [materials, setMaterials] = useState([]);
    const [tags, setTags] = useState([]);
    const [hubs, setHubs] = useState([]);

    const [selectedMaterial, setSelectedMaterial] = useState('');
    const [selectedTag, setSelectedTag] = useState('');
    const [selectedHub, setSelectedHub] = useState('');

    const [results, setResults] = useState([]);
    const [hasSearched, setHasSearched] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Load filter dropdown values on mount
    useEffect(() => {
        Promise.all([
            fetch('/api/materials').then(r => r.json()),
            fetch('/api/tags').then(r => r.json()),
            fetch('/api/hubs').then(r => r.json())
        ])
            .then(([matData, tagData, hubData]) => {
                setMaterials(matData);
                setTags(tagData);
                setHubs(hubData);
            })
            .catch(() => setError('Failed to load filter options.'));
    }, []);

    const handleSearch = (e) => {
        e.preventDefault();
        setError(null);

        if (!selectedMaterial && !selectedTag && !selectedHub) {
            setError('Please select at least one filter criterion before searching.');
            return;
        }

        setLoading(true);
        setHasSearched(true);

        const params = new URLSearchParams();
        if (selectedMaterial) params.append('material', selectedMaterial);
        if (selectedTag) params.append('tag', selectedTag);
        if (selectedHub) params.append('hub_id', selectedHub);

        fetch(`/api/search?${params.toString()}`)
            .then(async (res) => {
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Search failed');
                return data;
            })
            .then(data => {
                setResults(data);
                setLoading(false);
            })
            .catch(err => {
                setError(err.message);
                setResults([]);
                setLoading(false);
            });
    };

    const handleReset = () => {
        setSelectedMaterial('');
        setSelectedTag('');
        setSelectedHub('');
        setResults([]);
        setHasSearched(false);
        setError(null);
    };

    return (
        <div>
            <h2 className="mb-3">Conditional Build Search</h2>
            <p className="text-muted">Filter community build logs by specific materials, techniques, or craft hubs.</p>

            <Card className="shadow-sm border-0 mb-4 bg-light">
                <Card.Body>
                    <Form onSubmit={handleSearch}>
                        <Row className="g-3">
                            <Col md={4}>
                                <Form.Group controlId="filterMaterial">
                                    <Form.Label className="fw-semibold">Material</Form.Label>
                                    <Form.Select value={selectedMaterial} onChange={e => setSelectedMaterial(e.target.value)}>
                                        <option value="">-- Any Material --</option>
                                        {materials.map(m => (
                                            <option key={m.id} value={m.name}>{m.name}</option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            </Col>

                            <Col md={4}>
                                <Form.Group controlId="filterTag">
                                    <Form.Label className="fw-semibold">Tag</Form.Label>
                                    <Form.Select value={selectedTag} onChange={e => setSelectedTag(e.target.value)}>
                                        <option value="">-- Any Tag --</option>
                                        {tags.map(t => (
                                            <option key={t.id} value={t.name}>#{t.name}</option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            </Col>

                            <Col md={4}>
                                <Form.Group controlId="filterHub">
                                    <Form.Label className="fw-semibold">Craft Hub</Form.Label>
                                    <Form.Select value={selectedHub} onChange={e => setSelectedHub(e.target.value)}>
                                        <option value="">-- Any Hub --</option>
                                        {hubs.map(h => (
                                            <option key={h.id} value={h.id}>{h.name}</option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                        </Row>

                        <div className="mt-3 d-flex gap-2">
                            <Button type="submit" variant="primary">Search Builds</Button>
                            <Button type="button" variant="outline-secondary" onClick={handleReset}>Reset Filters</Button>
                        </div>
                    </Form>
                </Card.Body>
            </Card>

            {error && <Alert variant="warning">{error}</Alert>}

            {loading ? (
                <div className="text-center py-5"><Spinner animation="border" /></div>
            ) : hasSearched && results.length === 0 && !error ? (
                <Alert variant="info">No build logs matched your exact filter combination.</Alert>
            ) : (
                <Row xs={1} md={2} className="g-4">
                    {results.map(post => (
                        <Col key={post.id}>
                            <Card className="h-100 shadow-sm border-0">
                                <Card.Body className="d-flex flex-column">
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <Badge bg="secondary">{post.hub_name}</Badge>
                                        <small className="text-muted">By {post.author_name}</small>
                                    </div>
                                    <Card.Title>{post.title}</Card.Title>
                                    <Card.Text className="text-truncate flex-grow-1">{post.content}</Card.Text>

                                    <div className="mt-3">
                                        <div className="d-flex justify-content-between small text-muted mb-1">
                                            <span>Completion</span>
                                            <span>{post.completion_pct}%</span>
                                        </div>
                                        <ProgressBar now={post.completion_pct} variant={post.completion_pct === 100 ? 'success' : 'primary'} />
                                    </div>

                                    <LinkContainer to={`/posts/${post.id}`} className="mt-3">
                                        <Button variant="outline-primary" size="sm">View Build Log</Button>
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