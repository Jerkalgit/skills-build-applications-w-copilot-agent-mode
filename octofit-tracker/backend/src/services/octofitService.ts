import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Invalid activity input'), { status: 400 });
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || !mongoose.isValidObjectId(userId)
    || !mongoose.isValidObjectId(teamId)
    || typeof type !== 'string'
    || type.trim().length === 0
    || typeof minutes !== 'number'
    || !Number.isInteger(minutes)
    || minutes <= 0
  ) {
    throw Object.assign(new Error('Invalid activity input'), { status: 400 });
  }

  const [user, team] = await Promise.all([
    User.findById(userId),
    Team.findById(teamId),
  ]);
  if (!user || !team) {
    throw Object.assign(new Error('User or team not found'), { status: 404 });
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Team name is required'), { status: 400 });
  }

  const { name, mascot, members } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw Object.assign(new Error('Team name is required'), { status: 400 });
  }

  const memberIds = Array.isArray(members)
    ? members.filter((member): member is string =>
      typeof member === 'string' && mongoose.isValidObjectId(member))
    : [];

  if (Array.isArray(members) && memberIds.length !== members.length) {
    throw Object.assign(new Error('Invalid team member ID'), { status: 400 });
  }

  return Team.create({
    name: name.trim(),
    mascot: typeof mascot === 'string' ? mascot : undefined,
    members: memberIds,
  });
}

export async function getLeaderboard() {
  const teams = await Team.find().lean();
  const entries = await Promise.all(teams.map(async (team) => {
    const activities = await Activity.find({ team: team._id }).lean();
    const totalPoints = activities.reduce(
      (sum, activity) => sum + (typeof activity.points === 'number' ? activity.points : 0),
      0,
    );
    return {
      teamName: team.name,
      totalPoints,
    };
  }));

  return entries
    .sort((first, second) =>
      second.totalPoints - first.totalPoints
      || String(first.teamName).localeCompare(String(second.teamName)))
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const recentActivity = await Activity.findOne({ user: user._id })
    .sort({ occurredAt: -1 })
    .lean();

  const activityFocus: Record<string, string> = {
    run: 'endurance',
    cycle: 'endurance',
    strength: 'strength',
    walk: 'mobility',
  };
  const focus = recentActivity && typeof recentActivity.type === 'string'
    ? activityFocus[recentActivity.type] ?? user.fitnessGoal
    : user.fitnessGoal;

  const matchingWorkout = await Workout.findOne({
    focus,
  }).lean();
  const workout = matchingWorkout ?? await Workout.findOne().lean();
  if (!workout) {
    return [];
  }

  const recentDescription = recentActivity?.type
    ? `Based on your recent ${recentActivity.type} activity`
    : `Based on your ${focus} fitness goal`;
  return [{
    ...workout,
    reason: `${recentDescription}, this ${focus} workout matches your current goal.`,
  }];
}

export { User };
