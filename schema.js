const Joi = require("joi");

module.exports.listingSchema = Joi.object({
  listing: Joi.object({
    title: Joi.string().required(),

    description: Joi.string().required(),

    location: Joi.string().required(),

    country: Joi.string().required(),

    price: Joi.number().required().min(0),

    category: Joi.string()
      .valid(
        "Trending",
        "Rooms",
        "Iconic Cities",
        "Mountains",
        "Pools",
        "Castles",
        "Camping",
        "Farms",
        "Arctic",
        "Domes",
        "Boats",
        "Nature",
        "Beach",
        "Lakefront",
        "Cabins",
        "Glamping",
        "Luxury",
        "Villas",
      )
      .required(),

    image: Joi.object({
      url: Joi.string().allow("", null),
    }).allow(null),
  }).required(),
});

module.exports.reviewSchema = Joi.object({
  review: Joi.object({
    rating: Joi.number().required().min(1).max(5),

    comment: Joi.string().required(),
  }).required(),
});
