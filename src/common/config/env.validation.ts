import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().default(3000),

  DATABASE_URL: Joi.string().required(),
  DIRECT_URL: Joi.string().required(),

  // Optional until Module 5 wires MapsService. The Maps endpoints fail loudly if called without it.
  GOOGLE_MAPS_API_KEY: Joi.string().allow('').default(''),

  PICKME_RIDES_HANDOFF_URL: Joi.string().uri().required(),

  // Open-source geocoding / routing services. Defaults point to the public
  // instances; override in production to use a self-hosted or paid instance.
  NOMINATIM_URL: Joi.string().uri().default('https://nominatim.openstreetmap.org'),
  OSRM_URL: Joi.string().uri().default('https://router.project-osrm.org'),
});
