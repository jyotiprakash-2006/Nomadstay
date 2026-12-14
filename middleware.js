const mongoose = require("mongoose");
const Listing = require("./models/listing.js");
const Review = require("./models/review.js");
const Category = require("./models/category.js");
const ExpressError = require("./utils/ExpressError.js");
const { listingSchema, reviewSchema } = require("./schema.js");

function wantsJson(req) {
  const accept = req.headers.accept || "";
  return req.xhr || (accept.includes("application/json") && !accept.includes("text/html"));
}

function isAdminRole(user) {
  return Boolean(user && (user.role === "admin" || user.role === "superadmin"));
}

function isSuperAdminRole(user) {
  return Boolean(user && user.role === "superadmin");
}

module.exports.isLoggedIn = (req, res, next) => {
  if (!req.isAuthenticated() || !req.user) {
    if (wantsJson(req)) {
      return res.status(401).json({ error: "Authentication required" });
    }
    if (req.method === "GET") {
      req.session.redirectUrl = req.originalUrl;
    }
    req.flash("error", "You must be signed in to continue.");
    return res.redirect("/login");
  }
  if (req.user.isBlocked) {
    return req.logout((err) => {
      if (err) return next(err);
      if (wantsJson(req)) {
        return res.status(403).json({ error: "Your account has been blocked." });
      }
      req.flash("error", "Your account has been blocked by an administrator.");
      return res.redirect("/login");
    });
  }
  next();
};

module.exports.saveRedirecturl = (req, res, next) => {
  if (req.session.redirectUrl) {
    res.locals.redirectUrl = req.session.redirectUrl;
    delete req.session.redirectUrl;
  }
  next();
};

module.exports.isAdmin = (req, res, next) => {
  if (!req.isAuthenticated() || !req.user || req.user.isBlocked || !isAdminRole(req.user)) {
    if (wantsJson(req)) {
      return res.status(403).json({ error: "Admin access required" });
    }
    req.flash("error", "You do not have permission to access the admin dashboard.");
    return res.redirect("/listings");
  }
  next();
};

module.exports.isSuperAdmin = (req, res, next) => {
  if (!req.isAuthenticated() || !req.user || req.user.isBlocked || !isSuperAdminRole(req.user)) {
    if (wantsJson(req)) {
      return res.status(403).json({ error: "Super Admin access required" });
    }
    req.flash("error", "Access denied. Super Admin privileges are required.");
    return res.redirect("/listings");
  }
  next();
};

module.exports.isOwner = async (req, res, next) => {
  let { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    req.flash("error", "Listing not found.");
    return res.redirect("/listings");
  }
  const listing = await Listing.findById(id);
  if (!listing) {
    req.flash("error", "Listing you requested does not exist.");
    return res.redirect("/listings");
  }
  const isOwner =
    listing.owner && res.locals.currUser && listing.owner.equals(res.locals.currUser._id);
  const hasAdminPriv = isAdminRole(res.locals.currUser);
  if (!isOwner && !hasAdminPriv) {
    if (wantsJson(req)) {
      return res.status(403).json({ error: "You do not have permission to modify this listing." });
    }
    req.flash("error", "You are not authorized to modify this listing.");
    return res.redirect(`/listings/${id}`);
  }
  next();
};

module.exports.validateListing = async (req, res, next) => {
  try {
    let { error } = listingSchema.validate(req.body);
    if (error) {
      let errMsg = error.details.map((el) => el.message).join(",");
      return next(new ExpressError(400, errMsg));
    }
    await Category.ensureDefaults();
    const catName = req.body.listing.category.trim();
    const validCat = await Category.findOne({ name: catName });
    if (!validCat) {
      return next(new ExpressError(400, `"listing.category" must be a valid category`));
    }
    req.body.listing.category = validCat.name;
    next();
  } catch (err) {
    next(err);
  }
};

module.exports.validateReview = (req, res, next) => {
  let { error } = reviewSchema.validate(req.body);
  if (error) {
    let errMsg = error.details.map((el) => el.message).join(",");
    throw new ExpressError(400, errMsg);
  } else {
    next();
  }
};

module.exports.isReviewAuthor = async (req, res, next) => {
  let { id, reviewId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(reviewId)) {
    if (wantsJson(req)) {
      return res.status(404).json({ error: "Review not found" });
    }
    req.flash("error", "Review not found.");
    return res.redirect("/listings");
  }

  const [listing, review] = await Promise.all([
    Listing.findById(id),
    Review.findById(reviewId),
  ]);

  if (!listing || !review || !listing.reviews.some((revId) => revId.equals(review._id))) {
    if (wantsJson(req)) {
      return res.status(404).json({ error: "Review not found for this listing" });
    }
    req.flash("error", "Review not found.");
    return res.redirect(`/listings/${id}`);
  }

  const isAuthor =
    review.author && res.locals.currUser && review.author.equals(res.locals.currUser._id);
  const hasAdminPriv = isAdminRole(res.locals.currUser);

  if (!isAuthor && !hasAdminPriv) {
    if (wantsJson(req)) {
      return res.status(403).json({ error: "You are not authorized to delete this review." });
    }
    req.flash("error", "You do not have permission to delete this review.");
    return res.redirect(`/listings/${id}`);
  }
  next();
};
