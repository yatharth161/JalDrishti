import { Location } from '../models/Location.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listWards = asyncHandler(async (_req, res) => {
  const wards = await Location.find({ isActive: true })
    .select('name code city')
    .sort({ code: 1, name: 1 })
    .lean();

  return sendSuccess(res, {
    wards: wards.map((ward) => ({
      id: ward._id.toString(),
      name: ward.name,
      code: ward.code,
      city: ward.city,
    })),
  });
});
