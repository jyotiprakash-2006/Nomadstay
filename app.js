if (process.env.NODE_ENV != "production") {
  require("dotenv").config();
}

const express = require("express");
const app = express();
const mongoose = require("mongoose");
const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const ExpressError = require("./utils/ExpressError.js");
const session = require("express-session");
const flash = require("connect-flash");
const passport = require("passport");
const LocalStrategy = require("passport-local").Strategy;
const User = require("./models/user.js");
const Category = require("./models/category.js");
const SiteSetting = require("./models/siteSetting.js");

const listingRouter = require("./routes/listing.js");
const reviewRouter = require("./routes/review.js");
const usersignupRouter = require("./routes/usersignup.js");
const adminRouter = require("./routes/admin.js");
const superAdminRouter = require("./routes/superAdmin.js");

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(methodOverride("_method"));

app.engine("ejs", ejsMate);

app.use(express.static(path.join(__dirname, "/public")));

mongoose.set("strictQuery", false);

const MONGO_URL = process.env.MONGO_URL;

// ================= MONGODB =================

mongoose
  .connect(MONGO_URL)
  .then(async () => {
    console.log("MongoDB connected");
    await Category.ensureDefaults();
    await SiteSetting.getSettings();
  })
  .catch((err) => {
    console.log("MongoDB connection error:", err);
  });

const sessionOptions = {
  secret: process.env.SESSION_SECRET || "supersecretcode",
  resave: false,
  saveUninitialized: false,

  cookie: {
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    maxAge: 7 * 24 * 60 * 60 * 1000,
    httpOnly: true,
  },
};

app.use(session(sessionOptions));

// ================= FLASH =================

app.use(flash());

// ================= PASSPORT =================

app.use(passport.initialize());

app.use(passport.session());

passport.use(new LocalStrategy(User.authenticate()));

passport.serializeUser(User.serializeUser());

passport.deserializeUser(User.deserializeUser());

// Enforce block status even on existing sessions
app.use((req, res, next) => {
  if (req.user && req.user.isBlocked) {
    return req.logout((err) => {
      if (err) return next(err);
      req.flash("error", "Your account has been blocked by an administrator.");
      return res.redirect("/login");
    });
  }
  next();
});

// ================= GLOBAL VARIABLES =================

app.use(async (req, res, next) => {
  try {
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    if (req.user) {
      res.locals.currUser = {
        _id: req.user._id,
        username: req.user.username,
        email: req.user.email,
        role: req.user.role,
        isBlocked: req.user.isBlocked,
      };
    } else {
      res.locals.currUser = null;
    }

    await Category.ensureDefaults();
    const [activeCategories, siteSettings] = await Promise.all([
      Category.find({ isActive: true }).sort({ order: 1, name: 1 }).lean(),
      SiteSetting.getSettings(),
    ]);
    res.locals.activeCategories = activeCategories;
    res.locals.siteSettings = siteSettings;
    next();
  } catch (err) {
    next(err);
  }
});

// ================= ROUTES =================

app.get("/", (req, res) => {
  res.redirect("/listings");
});

app.get("/privacy", (req, res) => {
  res.render("pages/info.ejs", {
    pageTitle: "Privacy Policy",
    pageIcon: "fa-solid fa-shield-halved",
    pageBody: res.locals.siteSettings.privacyContent,
  });
});

app.get("/terms", (req, res) => {
  res.render("pages/info.ejs", {
    pageTitle: "Terms of Service",
    pageIcon: "fa-solid fa-file-contract",
    pageBody: res.locals.siteSettings.termsContent,
  });
});

app.get("/contact", (req, res) => {
  res.render("pages/info.ejs", {
    pageTitle: "Contact & About NomadStay",
    pageIcon: "fa-solid fa-envelope",
    pageBody: res.locals.siteSettings.aboutContent,
    showContact: true,
  });
});

app.use("/listings", listingRouter);

app.use("/listings/:id/reviews", reviewRouter);

app.use("/admin", adminRouter);

app.use("/super-admin", superAdminRouter);

app.use("/", usersignupRouter);

// ================= 404 =================

app.use((req, res, next) => {
  next(new ExpressError(404, "Page Not Found!"));
});

// ================= ERROR =================

app.use((err, req, res, next) => {
  let { statusCode = 500, message = "Something went Wrong!" } = err;

  res.status(statusCode).render("error.ejs", {
    message,
  });
});

// ================= SERVER =================

app.listen(8080, () => {
  console.log("http://localhost:8080/listings");
});
