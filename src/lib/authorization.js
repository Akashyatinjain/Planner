import { prisma } from "./db";
import { getCurrentUser } from "./auth";

const ROLE_WEIGHT = {
  VIEWER: 1,
  EDITOR: 2,
  OWNER: 3,
};

export class AuthzError extends Error {
  constructor(message, statusCode = 403) {
    super(message);
    this.name = "AuthzError";
    this.statusCode = statusCode;
  }
}

/**
 * Require a valid, active authenticated user.
 */
export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthzError("Authentication required.", 401);
  }
  return user;
}

/**
 * Require global ADMIN role.
 * Note: global admins cannot view private user trips unless explicitly added as a TripMember.
 */
export async function requireAdmin() {
  const user = await requireAuth();
  if (user.role !== "ADMIN") {
    throw new AuthzError("Administrator access required.", 403);
  }
  return user;
}

/**
 * Verify that the authenticated user has direct ownership or explicit membership
 * on a trip with at least `minRole`.
 * @param {string} tripId
 * @param {"VIEWER" | "EDITOR" | "OWNER"} [minRole="VIEWER"]
 */
export async function requireTripAccess(tripId, minRole = "VIEWER") {
  const user = await requireAuth();

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      members: {
        where: { userId: user.id },
        select: { role: true },
      },
    },
  });

  if (!trip) {
    throw new AuthzError("Trip not found.", 404);
  }

  let effectiveRole = null;
  if (trip.ownerId === user.id) {
    effectiveRole = "OWNER";
  } else if (trip.members.length > 0) {
    effectiveRole = trip.members[0].role === "OWNER" ? "EDITOR" : trip.members[0].role;
  }

  if (!effectiveRole || ROLE_WEIGHT[effectiveRole] < ROLE_WEIGHT[minRole]) {
    throw new AuthzError("You do not have permission to perform this action on this trip.", 403);
  }

  return { user, trip, role: effectiveRole };
}

export async function requireTripParticipants(trip, userIds) {
  const members = new Set(userIds);
  members.delete(trip.ownerId);
  if (members.size === 0) return;

  const count = await prisma.tripMember.count({
    where: { tripId: trip.id, userId: { in: [...members] } },
  });
  if (count !== members.size) {
    throw new AuthzError("All participants must belong to this trip.", 422);
  }
}
