import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { Container } from 'react-bootstrap';
import Header from './components/Header';
import Footer from './components/Footer';
import Home from './components/Home';
import Hubs from './components/Hubs';
import CreateEditPost from "./components/CreateEditPost";
import BuildLogDetail from "./components/BuildLogDetail";
import Search from "./components/Search";
import Profile from "./components/Profile";
import Settings from "./components/Settings";
import Login from "./components/Login";
import {AuthProvider} from "./context/AuthContext";

export default function App() {
    return (
        <AuthProvider>
        <div className="d-flex flex-column min-vh-100">
            <Header />
            <Container className="flex-grow-1 my-4">
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/hubs" element={<Hubs />} />
                    <Route path="/posts/:id" element={<BuildLogDetail />} />
                    <Route path="/create" element={<CreateEditPost />} />
                    <Route path="/edit/:id" element={<CreateEditPost />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/search" element={<Search />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/settings" element={<Settings />} />
                </Routes>
            </Container>
            <Footer />
        </div>
        </AuthProvider>
    );
}