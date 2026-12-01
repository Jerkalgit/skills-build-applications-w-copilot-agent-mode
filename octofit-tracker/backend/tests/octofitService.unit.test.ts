import { beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';

const mocks = vi.hoisted(() => ({
  activityCreate: vi.fn(),
  activityFind: vi.fn(),
  activityFindOne: vi.fn(),
  teamCreate: vi.fn(),
  teamFindById: vi.fn(),
  teamFind: vi.fn(),
  userFindById: vi.fn(),
  userFindOne: vi.fn(),
  workoutFindOne: vi.fn(),
}));

vi.mock('../src/models/index.js', () => ({
  Activity: {
    create: mocks.activityCreate,
    find: mocks.activityFind,
    findOne: mocks.activityFindOne,
  },
  Team: {
    create: mocks.teamCreate,
    findById: mocks.teamFindById,
    find: mocks.teamFind,
  },
  User: {
    findById: mocks.userFindById,
    findOne: mocks.userFindOne,
  },
  Workout: {
    findOne: mocks.workoutFindOne,
  },
}));

import {
  createActivity,
  createTeam,
  getLeaderboard,
  suggestWorkouts,
} from '../src/services/octofitService.js';

describe('OctoFit service unit tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects a team without a name', async () => {
    await expect(createTeam({ mascot: 'Mona' })).rejects.toMatchObject({ status: 400 });
    expect(mocks.teamCreate).not.toHaveBeenCalled();
  });

  it('creates a team with valid members', async () => {
    const memberId = new mongoose.Types.ObjectId().toString();
    const created = { _id: new mongoose.Types.ObjectId(), name: 'Octocats', mascot: 'Mona', members: [memberId] };
    mocks.teamCreate.mockResolvedValue(created);

    await expect(createTeam({ name: '  Octocats  ', mascot: 'Mona', members: [memberId] }))
      .resolves.toEqual(created);
    expect(mocks.teamCreate).toHaveBeenCalledWith({
      name: 'Octocats',
      mascot: 'Mona',
      members: [memberId],
    });
  });

  it('rejects malformed activity IDs and non-positive durations', async () => {
    await expect(createActivity({ userId: 'bad', teamId: 'bad', type: 'run', minutes: 30 }))
      .rejects.toMatchObject({ status: 400 });
    await expect(createActivity({
      userId: new mongoose.Types.ObjectId().toString(),
      teamId: new mongoose.Types.ObjectId().toString(),
      type: 'run',
      minutes: 0,
    })).rejects.toMatchObject({ status: 400 });
    expect(mocks.activityCreate).not.toHaveBeenCalled();
  });

  it('rejects references that do not exist', async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const teamId = new mongoose.Types.ObjectId().toString();
    mocks.userFindById.mockResolvedValue({ _id: userId });
    mocks.teamFindById.mockResolvedValue(null);

    await expect(createActivity({ userId, teamId, type: 'run', minutes: 30 }))
      .rejects.toMatchObject({ status: 404 });
    expect(mocks.activityCreate).not.toHaveBeenCalled();
  });

  it('creates an activity with computed points and a current date', async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const teamId = new mongoose.Types.ObjectId().toString();
    mocks.userFindById.mockResolvedValue({ _id: userId });
    mocks.teamFindById.mockResolvedValue({ _id: teamId });
    mocks.activityCreate.mockImplementation(async (input: Record<string, unknown>) => input);

    const activity = await createActivity({ userId, teamId, type: 'run', minutes: 30 });

    expect(activity).toMatchObject({
      user: userId,
      team: teamId,
      type: 'run',
      minutes: 30,
      points: 30,
    });
    expect(activity.occurredAt).toBeInstanceOf(Date);
  });

  it('ranks teams by total activity points', async () => {
    mocks.teamFind.mockReturnValue({
      lean: vi.fn().mockResolvedValue([
        { _id: 'team-a', name: 'Octocats' },
        { _id: 'team-b', name: 'Robocats' },
      ]),
    });
    mocks.activityFind
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([{ points: 25 }]) })
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([{ points: 20 }, { points: 15 }]) });

    await expect(getLeaderboard()).resolves.toEqual([
      { teamName: 'Robocats', totalPoints: 35, rank: 1 },
      { teamName: 'Octocats', totalPoints: 25, rank: 2 },
    ]);
  });

  it('returns 404 for an unknown workout user', async () => {
    mocks.userFindOne.mockReturnValue({
      lean: vi.fn().mockResolvedValue(null),
    });

    await expect(suggestWorkouts('nobody@example.com'))
      .rejects.toMatchObject({ status: 404 });
  });
});
