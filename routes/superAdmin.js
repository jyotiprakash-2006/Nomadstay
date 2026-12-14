const express = require("express");
const router = express.Router();
const wrapAsync = require("../utils/wrapAsync.js");
const { isLoggedIn, isSuperAdmin } = require("../middleware.js");
const superAdminController = require("../controllers/superAdmin.js");

// All Super Admin routes require authenticated Super Admin privileges
router.use(isLoggedIn, isSuperAdmin);

// Analytics Dashboard
router.get("/", wrapAsync(superAdminController.analytics));

// User Management
router.get("/users", wrapAsync(superAdminController.listUsers));
router.patch("/users/:userId/role", wrapAsync(superAdminController.updateUserRole));
router.patch("/users/:userId/block", wrapAsync(superAdminController.toggleUserBlock));
router.delete("/users/:userId", wrapAsync(superAdminController.deleteUser));

// Listing Management
router.get("/listings", wrapAsync(superAdminController.listListings));
router.patch("/listings/:id/status", wrapAsync(superAdminController.updateListingStatus));

// Review Management
router.get("/reviews", wrapAsync(superAdminController.listReviews));
router.delete("/reviews/:reviewId", wrapAsync(superAdminController.deleteReview));

// Website & Category Management
router.get("/website", wrapAsync(superAdminController.websiteManagement));
router.post("/categories", wrapAsync(superAdminController.createCategory));
router.patch("/categories/:categoryId/toggle", wrapAsync(superAdminController.toggleCategory));
router.delete("/categories/:categoryId", wrapAsync(superAdminController.deleteCategory));
router.put("/website/settings", wrapAsync(superAdminController.updateSettings));

module.exports = router;
