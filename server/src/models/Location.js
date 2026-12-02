import mongoose from 'mongoose';

const { Schema } = mongoose;

function isValidLngLat(coords) {
  if (!Array.isArray(coords) || coords.length !== 2) return false;
  const [lng, lat] = coords;
  return (
    typeof lng === 'number' &&
    typeof lat === 'number' &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

const boundarySchema = new Schema(
  {
    type: {
      type: String,
      enum: ['Polygon', 'MultiPolygon'],
      required: true,
    },
    coordinates: {
      type: Schema.Types.Mixed,
      required: true,
    },
  },
  { _id: false }
);

const locationSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Ward name is required'],
      trim: true,
      minlength: [2, 'Ward name must be at least 2 characters'],
      maxlength: [100, 'Ward name must not exceed 100 characters'],
    },
    code: {
      type: String,
      required: [true, 'Ward code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [20, 'Ward code must not exceed 20 characters'],
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      maxlength: [100, 'City must not exceed 100 characters'],
    },
    centroid: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: [true, 'Centroid coordinates [lng, lat] are required'],
        validate: {
          validator: isValidLngLat,
          message: 'Centroid coordinates must be [longitude, latitude] within valid ranges',
        },
      },
    },
    boundary: {
      type: boundarySchema,
      default: undefined,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

locationSchema.index({ centroid: '2dsphere' });
locationSchema.index({ boundary: '2dsphere' }, { sparse: true });

export const Location = mongoose.model('Location', locationSchema);
