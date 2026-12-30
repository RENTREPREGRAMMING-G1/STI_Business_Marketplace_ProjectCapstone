<?php
session_start(['cookie_httponly' => true, 'cookie_samesite' => 'Lax']);
header('Content-Type: application/json');

function reply($ok, $message) {
    echo json_encode(['ok' => $ok, 'message' => $message]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') reply(false, 'Invalid request.');
$in = json_decode(file_get_contents('php://input'), true) ?: [];
$email = trim($in['email'] ?? '');
$password = $in['password'] ?? '';
$name = trim($in['name'] ?? '');
$action = $in['action'] ?? '';
$signup = $action === 'signup';

if ($action === 'me') {
    echo json_encode(['ok' => isset($_SESSION['user_id']), 'id' => $_SESSION['user_id'] ?? null,
        'name' => $_SESSION['name'] ?? '', 'email' => $_SESSION['email'] ?? '']);
    exit;
}
if ($action === 'logout') {
    $_SESSION = [];
    session_destroy();
    reply(true, 'Logged out.');
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8) {
    reply(false, 'Enter a valid email and a password of at least 8 characters.');
}

try {
    // XAMPP defaults: user "root", empty password
    $db = new mysqli('localhost', 'root', '', 'sti_marketplace');

    if ($signup) {
        if ($name === '') reply(false, 'Enter your full name.');
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $q = $db->prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)');
        $q->bind_param('sss', $name, $email, $hash);
        $q->execute();
        reply(true, 'Account created. You can now log in.');
    }

    $q = $db->prepare('SELECT id, name, password_hash FROM users WHERE email = ?');
    $q->bind_param('s', $email);
    $q->execute();
    $user = $q->get_result()->fetch_assoc();
    if (!$user || !password_verify($password, $user['password_hash'])) {
        reply(false, 'Wrong email or password.');
    }
    session_regenerate_id(true);
    $_SESSION['user_id'] = $user['id'];
    $_SESSION['name'] = $user['name'];
    $_SESSION['email'] = $email;
    reply(true, 'Welcome, ' . $user['name'] . '!');
} catch (mysqli_sql_exception $e) {
    reply(false, $e->getCode() === 1062 ? 'That email is already registered.' : 'Database error. Check that MySQL is running.');
}