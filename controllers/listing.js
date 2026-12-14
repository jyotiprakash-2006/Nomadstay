const Listing = require("../models/listing");
const Category = require("../models/category");
const SiteSetting = require("../models/siteSetting");

module.exports.index = async (req, res) => {
  const { category, search } = req.query;

  const conditions = [
    { $or: [{ status: "approved" }, { status: { $exists: false } }] },
  ];

  if (category) {
    conditions.push({ category });
  }

  if (search) {
    const safeRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    conditions.push({
      $or: [
        { title: safeRegex },
        { location: safeRegex },
        { country: safeRegex },
        { category: safeRegex },
      ],
    });
  }

  const query = conditions.length > 1 ? { $and: conditions } : conditions[0];
  const allListings = await Listing.find(query);

  res.render("listings/index.ejs", { allListings, activeCategoryFilter: category || "" });
};

module.exports.renderNewForm = async (req, res) => {
  await Category.ensureDefaults();
  const categories = await Category.find({ isActive: true }).sort({ order: 1, name: 1 });
  res.render("listings/new", { categories });
};

module.exports.showListing = async (req, res) => {
  let { id } = req.params;

  const listing = await Listing.findById(id)
    .populate({
      path: "reviews",
      populate: {
        path: "author",
        select: "username role",
      },
    })
    .populate("owner", "username role");

  if (!listing) {
    req.flash("error", "Listing you requested for does not exist");
    return res.redirect("/listings");
  }

  const isPrivilegedViewer =
    req.user &&
    ((listing.owner && listing.owner._id.equals(req.user._id)) ||
      req.user.role === "admin" ||
      req.user.role === "superadmin");

  if (listing.status && listing.status !== "approved" && !isPrivilegedViewer) {
    req.flash("error", "This listing is currently unavailable.");
    return res.redirect("/listings");
  }

  res.render("listings/show.ejs", { listing });
};

module.exports.createListing = async (req, res) => {
  const settings = await SiteSetting.getSettings();
  const newListing = new Listing(req.body.listing);
  newListing.owner = req.user._id;

  const isAdminCreator = req.user.role === "admin" || req.user.role === "superadmin";
  newListing.status = isAdminCreator || settings.autoApproveListings ? "approved" : "pending";

  if (req.file) {
    newListing.image = {
      url: req.file.path,
      filename: req.file.filename,
    };
  }

  await newListing.save();

  if (newListing.status === "pending") {
    req.flash("success", "Listing submitted! It is pending Super Admin approval.");
  } else {
    req.flash("success", "Listing created successfully");
  }

  if (req.query.redirect === "super-admin" || req.body?.redirect === "super-admin") {
    return res.redirect("/super-admin/listings");
  }
  res.redirect("/listings");
};

module.exports.renderEditFrom = async (req, res) => {
  let { id } = req.params;

  await Category.ensureDefaults();
  const [listing, categories] = await Promise.all([
    Listing.findById(id),
    Category.find().sort({ order: 1, name: 1 }),
  ]);

  if (!listing) {
    req.flash("error", "Listing you requested for does not exist");
    return res.redirect("/listings");
  }

  let originalImageurl = listing.image?.url || "";
  if (originalImageurl) {
    originalImageurl = originalImageurl.replace("/upload", "/upload/h_300,w_150");
  }

  res.render("listings/edit.ejs", {
    listing,
    originalImageurl,
    categories,
  });
};

module.exports.updateListing = async (req, res) => {
  let { id } = req.params;

  const listingData = {
    ...req.body.listing,
  };

  if (typeof listingData.image === "string") {
    if (listingData.image.trim()) {
      listingData.image = { url: listingData.image.trim() };
    } else {
      delete listingData.image;
    }
  } else if (listingData.image && !listingData.image.url) {
    delete listingData.image;
  }

  let listing = await Listing.findByIdAndUpdate(id, listingData, {
    new: true,
    runValidators: true,
  });

  if (typeof req.file !== "undefined") {
    let url = req.file.path;
    let filename = req.file.filename;

    listing.image = {
      url,
      filename,
    };

    await listing.save();
  }

  req.flash("success", "Listing updated successfully");
  if (req.query.redirect === "super-admin" || req.body?.redirect === "super-admin") {
    return res.redirect("/super-admin/listings");
  }
  res.redirect(`/listings/${id}`);
};

module.exports.destroyListing = async (req, res) => {
  let { id } = req.params;

  await Listing.findByIdAndDelete(id);

  req.flash("success", "Listing deleted successfully");
  if (req.query.redirect === "super-admin" || req.body?.redirect === "super-admin") {
    return res.redirect("/super-admin/listings");
  }
  if (req.query.redirect === "admin" || req.body?.redirect === "admin") {
    return res.redirect("/admin");
  }
  res.redirect("/listings");
};
