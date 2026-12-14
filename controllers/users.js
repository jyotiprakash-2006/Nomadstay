const User = require("../models/user.js");

module.exports.renderSignupForm = (req, res) => {
  res.render("users/signup.ejs");
};

module.exports.userSignup = async (req, res) => {
  try {
    let { username, email, password } = req.body;
    username = username ? username.trim() : "";
    email = email ? email.trim() : "";

    if (!username || !email || !password) {
      req.flash("error", "Username, email, and password are required.");
      return res.redirect("/signup");
    }

    const existingEmail = await User.findOne({
      email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
    });
    if (existingEmail) {
      req.flash("error", "An account with this email is already registered.");
      return res.redirect("/signup");
    }

    // Explicitly enforce standard user role and unblocked state regardless of request payload
    const newUser = new User({
      username,
      email,
      role: "user",
      isBlocked: false,
    });
    await User.register(newUser, password);

    req.flash("success", "Account created successfully! Please log in to continue.");
    return res.redirect("/login");
  } catch (e) {
    req.flash("error", e.message || "Signup failed. Please try again.");
    return res.redirect("/signup");
  }
};

module.exports.renderLoginForm = (req, res) => {
  res.render("users/login.ejs");
};

module.exports.login = (req, res, next) => {
  if (req.user && req.user.isBlocked) {
    return req.logout((err) => {
      if (err) return next(err);
      req.flash("error", "Your account has been blocked by an administrator.");
      return res.redirect("/login");
    });
  }
  req.flash("success", "Welcome back to NomadStay!");
  const redirectUrl =
    req.user && req.user.role === "admin"
      ? "/admin"
      : res.locals.redirectUrl || "/listings";
  res.redirect(redirectUrl);
};

module.exports.logout = (req, res, next) => {
  req.logout((err) => {
    if (err) {
      return next(err);
    }
    req.flash("success", "Logged out successfully!");
    res.redirect("/listings");
  });
};
