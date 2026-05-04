import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import * as fs from 'fs-extra';
import * as path from 'path';

const ajv = new Ajv({ allErrors: true, verbose: true });
addFormats(ajv);

const schemaPath = path.resolve(__dirname, '../../spec/m3-internal-api.schema.json');
const schema = fs.readJsonSync(schemaPath);
const validate = ajv.compile(schema);

const rawDataDir = path.resolve(__dirname, '../../data/raw');

// Get list of harvested components
const files = fs.existsSync(rawDataDir) 
  ? fs.readdirSync(rawDataDir).filter(f => f.endsWith('.json'))
  : [];

describe('M3 Raw Token Validation', () => {
  if (files.length === 0) {
    it('should find harvested components', () => {
      expect(files.length).toBeGreaterThan(0);
    });
  }

  files.forEach(file => {
    it(`should validate ${file} against the internal API schema`, async () => {
      const data = await fs.readJson(path.join(rawDataDir, file));
      const valid = validate(data);
      
      if (!valid) {
        // Prepare a readable error report
        const errors = validate.errors?.map(err => ({
          path: err.instancePath,
          message: err.message,
          params: err.params,
          value: err.data
        }));
        
        // Log to console for the user to inspect and fix the schema
        console.error(`\n[Validation Failure] ${file}:`);
        console.error(JSON.stringify(errors, null, 2));
      }
      
      expect(valid, `Validation failed for ${file}. See above for error details.`).toBe(true);
    });
  });
});
