const mockExecAsync = jest.fn().mockResolvedValue(undefined);
const mockCloseAsync = jest.fn().mockResolvedValue(undefined);
const mockDb = {
  execAsync: mockExecAsync,
  closeAsync: mockCloseAsync,
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue(mockDb),
}));

import { initDatabase, getDatabase, closeDatabase } from '../../persistence/database';

describe('Database Initialization', () => {
  beforeEach(async () => {
    await closeDatabase();
    jest.clearAllMocks();
  });

  it('should throw if getDatabase is called before init', () => {
    expect(() => getDatabase()).toThrow(
      'Database not initialized. Call initDatabase() before accessing the database.'
    );
  });

  it('should open the database and run schema creation', async () => {
    const db = await initDatabase();

    expect(db).toBe(mockDb);
    expect(mockExecAsync).toHaveBeenCalledTimes(1);

    const sql = mockExecAsync.mock.calls[0][0] as string;
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS swipe_records');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS summaries');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS sessions');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS trash');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS settings');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS idx_swipe_session');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS idx_swipe_photo');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS idx_trash_expires');
  });

  it('should return the same instance on subsequent calls', async () => {
    const db1 = await initDatabase();
    const db2 = await initDatabase();

    expect(db1).toBe(db2);
    expect(mockExecAsync).toHaveBeenCalledTimes(1);
  });

  it('should return the database via getDatabase after init', async () => {
    await initDatabase();
    const db = getDatabase();
    expect(db).toBe(mockDb);
  });

  it('should close the database and reset the singleton', async () => {
    await initDatabase();
    await closeDatabase();

    expect(mockCloseAsync).toHaveBeenCalledTimes(1);
    expect(() => getDatabase()).toThrow();
  });

  it('should allow re-initialization after close', async () => {
    await initDatabase();
    await closeDatabase();

    const db = await initDatabase();
    expect(db).toBe(mockDb);
    expect(mockExecAsync).toHaveBeenCalledTimes(2);
  });

  it('should include CHECK constraints in schema', async () => {
    await initDatabase();
    const sql = mockExecAsync.mock.calls[0][0] as string;

    expect(sql).toContain("CHECK(action IN ('kept', 'trashed'))");
    expect(sql).toContain("CHECK(source IN ('ml', 'metadata_only'))");
  });

  it('should include correct default values in schema', async () => {
    await initDatabase();
    const sql = mockExecAsync.mock.calls[0][0] as string;

    expect(sql).toContain('face_count INTEGER NOT NULL DEFAULT 0');
    expect(sql).toContain('current_photo_index INTEGER NOT NULL DEFAULT 0');
    expect(sql).toContain('total_photos INTEGER NOT NULL DEFAULT 0');
    expect(sql).toContain('kept_count INTEGER NOT NULL DEFAULT 0');
    expect(sql).toContain('trashed_count INTEGER NOT NULL DEFAULT 0');
    expect(sql).toContain("sort_order TEXT NOT NULL DEFAULT 'newest_first'");
  });
});
