import React, { createContext, useState, useContext } from 'react';

const AuthContext = createContext(null);

const DEFAULT_USER = {
    id: 1,
    username: 'MakerOne',
    email: 'maker@needlethreads.io',
    bio: 'Default crafter portfolio'
};

export function AuthProvider({ children }) {
    const [currentUser, setCurrentUser] = useState(() => {
        const saved = localStorage.getItem('nt_user');
        return saved ? JSON.parse(saved) : DEFAULT_USER;
    });

    const loginUser = (userObj) => {
        setCurrentUser(userObj);
        localStorage.setItem('nt_user', JSON.stringify(userObj));
    };

    const logoutUser = () => {
        setCurrentUser(null);
        localStorage.removeItem('nt_user');
    };

    return (
        <AuthContext.Provider value={{ currentUser, loginUser, logoutUser }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);