import { resolveSessionContext } from "../middleware/authenticate.js";
import {
  loginUser,
  logoutSession,
  registerUser,
  sanitizeUser,
} from "../services/auth.service.js";
import {
  ACCESS_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
} from "../utils/token.js";

export async function register(req, res, next) {
  try {
    const user = await registerUser(req.body);
    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: { user },
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { user, accessToken } = await loginUser(req.body);
    res.cookie(ACCESS_COOKIE_NAME, accessToken, getAuthCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: { user },
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    await logoutSession(req.session, req.user);
    res.clearCookie(ACCESS_COOKIE_NAME, getClearAuthCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
      data: {},
    });
  } catch (err) {
    return next(err);
  }
}

export async function session(req, res) {
  const token = req.cookies?.[ACCESS_COOKIE_NAME];
  if (!token || typeof token !== "string") {
    return res.status(200).json({
      success: true,
      message: "No active session",
      data: { authenticated: false, user: null },
    });
  }

  try {
    const context = await resolveSessionContext(token);
    return res.status(200).json({
      success: true,
      message: "Active session retrieved",
      data: {
        authenticated: true,
        user: sanitizeUser(context.user),
      },
    });
  } catch {
    res.clearCookie(ACCESS_COOKIE_NAME, getClearAuthCookieOptions());
    return res.status(200).json({
      success: true,
      message: "No active session",
      data: { authenticated: false, user: null },
    });
  }
}

export async function me(req, res, next) {
  try {
    return res.status(200).json({
      success: true,
      message: "Authenticated user retrieved",
      data: { user: sanitizeUser(req.user) },
    });
  } catch (err) {
    return next(err);
  }
}
