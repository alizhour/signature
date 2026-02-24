// Passwords are bcrypt hashes. Default user password: "admin123"

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  role: string;
}

export const users: User[] = [
  {
    id: '1',
    email: 'admin@example.com',
    passwordHash:
      '$2b$10$4Xwn5pWr7Wpx/5chcjkwD.7EY.yvnwk7fJ3dv5oDRxgNCq5cMpSfi',
    role: 'admin',
  },
  {
    id: '2',
    email: 'user@example.com',
    passwordHash:
      '$2b$10$4Xwn5pWr7Wpx/5chcjkwD.7EY.yvnwk7fJ3dv5oDRxgNCq5cMpSfi',
    role: 'user',
  },
];
