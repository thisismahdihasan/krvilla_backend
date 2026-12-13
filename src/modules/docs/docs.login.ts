import type { Request, Response } from "express";

// A tiny login page for the API docs. It uses the normal login endpoint, which sets the login cookie,
// then opens the docs. The script is a separate file because the security headers block inline scripts.

const loginPage = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>KR Villa API docs - log in</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 360px; margin: 48px auto; padding: 0 16px; }
    label { display: block; margin-top: 16px; }
    input { width: 100%; padding: 10px; font-size: 16px; box-sizing: border-box; }
    button { margin-top: 24px; width: 100%; padding: 12px; font-size: 16px; }
    #error { color: #b00020; margin-top: 16px; }
  </style>
</head>
<body>
  <h1>KR Villa API docs</h1>
  <p>Admins only. Log in to continue.</p>
  <form id="login-form">
    <label>Email <input name="email" type="email" autocomplete="username" required></label>
    <label>Password <input name="password" type="password" autocomplete="current-password" required></label>
    <button type="submit">Log in</button>
  </form>
  <p id="error" role="alert"></p>
  <script src="login.js"></script>
</body>
</html>`;

const loginScript = `
document.getElementById("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const errorBox = document.getElementById("error");
  errorBox.textContent = "";
  const response = await fetch("/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
  });
  if (response.ok) {
    window.location.href = "./";
    return;
  }
  const body = await response.json().catch(() => ({}));
  errorBox.textContent = body.error || "Could not log in";
});
`;

export function showLoginPage(_req: Request, res: Response) {
  res.type("html").send(loginPage);
}

export function sendLoginScript(_req: Request, res: Response) {
  res.type("js").send(loginScript);
}
