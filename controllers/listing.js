const Listing = require("../models/listing");

module.exports.index = async (req, res) => {
  const { category, search } = req.query;

  let query = {};

  if (category) {
    query.category = category;
  }

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: "i" } },
      { location: { $regex: search, $options: "i" } },
      { country: { $regex: search, $options: "i" } },
      { category: { $regex: search, $options: "i" } },
    ];
  }

  const allListings = await Listing.find(query);

  res.render("listings/index.ejs", { allListings });
};

module.exports.renderNewForm = (req, res) => {
  res.render("listings/new");
};

module.exports.showListing = async (req, res) => {
  let { id } = req.params;

  const listing = await Listing.findById(id)
    .populate({
      path: "reviews",
      populate: {
        path: "author",
      },
    })
    .populate("owner");

  if (!listing) {
    req.flash("error", "Listing you requested for does not exist");
    return res.redirect("/listings");
  }

  res.render("listings/show.ejs", { listing });
};

module.exports.createListing = async (req, res, next) => {
  let url = req.file.path;
  let filename = req.file.filename;

  const newListing = new Listing(req.body.listing);

  newListing.owner = req.user._id;
  newListing.image = {
    url,
    filename,
  };

  await newListing.save();

  req.flash("success", "Listing created successfully");
  res.redirect("/listings");
};

module.exports.renderEditFrom = async (req, res) => {
  let { id } = req.params;

  const listing = await Listing.findById(id);

  if (!listing) {
    req.flash("error", "Listing you requested for does not exist");
    return res.redirect("/listings");
  }

  let originalImageurl = listing.image.url;

  originalImageurl = originalImageurl.replace("/upload", "/upload/h_300,w_150");

  res.render("listings/edit.ejs", {
    listing,
    originalImageurl,
  });
};

module.exports.updateListing = async (req, res) => {
  let { id } = req.params;

  const listingData = {
    ...req.body.listing,
  };

  if (typeof listingData.image === "string") {
    listingData.image = {
      url: listingData.image,
    };
  } else if (listingData.image && listingData.image.url) {
    listingData.image = {
      url: listingData.image.url,
    };
  }

  let listing = await Listing.findByIdAndUpdate(
    id,
    {
      ...req.body.listing,
    },
    {
      new: true,
    },
  );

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
  res.redirect(`/listings/${id}`);
};

module.exports.destroyListing = async (req, res) => {
  let { id } = req.params;

  await Listing.findByIdAndDelete(id);

  req.flash("success", "Listing deleted successfully");
  res.redirect("/listings");
};
