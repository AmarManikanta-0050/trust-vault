import { searchVerifiedUsers } from "../services/user.service.js";

export async function searchUsers(req, res, next) {
  try {
    const users = await searchVerifiedUsers({
      currentUser: req.user,
      query: req.query?.q,
    });

    return res.status(200).json({
      success: true,
      message: "Users retrieved",
      data: { users },
    });
  } catch (err) {
    return next(err);
  }
}
