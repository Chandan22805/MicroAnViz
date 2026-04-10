const neo4j = require('neo4j-driver');

let driver;

const getDriver = () => {
  if (!driver) {
    driver = neo4j.driver(
      process.env.NEO4J_URI || 'bolt://localhost:7687',
      neo4j.auth.basic(
        process.env.NEO4J_USERNAME || 'neo4j',
        process.env.NEO4J_PASSWORD || 'password'
      )
    );
  }
  return driver;
};

const getSession = () => getDriver().session();

const closeDriver = async () => {
  if (driver) {
    await driver.close();
    driver = null;
  }
};

const initializeSchema = async () => {
  const session = getSession();
  try {
    // Create constraints
    await session.run(`
      CREATE CONSTRAINT service_id IF NOT EXISTS
      FOR (s:Service) REQUIRE s.id IS UNIQUE
    `);
    await session.run(`
      CREATE INDEX service_name IF NOT EXISTS
      FOR (s:Service) ON (s.name)
    `);
    console.log('✅ Neo4j schema initialized');
  } catch (err) {
    console.warn('Schema init warning (may already exist):', err.message);
  } finally {
    await session.close();
  }
};

module.exports = { getDriver, getSession, closeDriver, initializeSchema };
