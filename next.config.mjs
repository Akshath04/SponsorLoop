export default {
  serverExternalPackages: ['@electric-sql/pglite'],
  // initDb reads the schema at runtime, so the hosted bundle must include it.
  outputFileTracingIncludes: { '/api/**': ['./lib/schema.sql'] },
};
