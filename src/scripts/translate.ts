/**
 * Translation runs from the command line, until the CMS page exists. Runs in
 * the API container, with the same budget guard and records as the CMS:
 *
 *   node dist/scripts/translate.js estimate [--languages sw,de] [--types faqs,tours] [--mode missing|outdated|all]
 *   node dist/scripts/translate.js submit   [same options] [--model claude-opus-5-5] [--names] --yes
 *   --names: only the name fields (tour titles, destination names…), to run before the rest
 *   node dist/scripts/translate.js status
 *   node dist/scripts/translate.js cancel <run-id>
 *
 * `estimate` and `status` cost nothing. `submit` sends a paid batch and needs
 * --yes. A finished batch is saved by the API's own timer within a minute.
 */
import { supabase } from '../config/supabase';
import { TRANSLATABLE } from '../utils/translations';
import {
  cancelRun,
  estimateWork,
  planWork,
  spendSoFar,
  submitRun,
  translationKeyConfigured,
  translationModel,
  type Mode
} from '../services/translation.service';
import Anthropic from '@anthropic-ai/sdk';

const args = process.argv.slice(2);
const command = args[0];
const option = (name: string): string | undefined => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};
const list = (value: string | undefined): string[] | undefined =>
  value ? value.split(',').map((item) => item.trim()).filter(Boolean) : undefined;

const money = (value: number) => `$${value.toFixed(2)}`;

/**
 * `--only type:uuid:path,...`, checked: a mistyped or empty filter stops the run
 * instead of quietly turning into "everything".
 */
const onlyFilter = (types: string[]): string[] | undefined => {
  if (args.some((arg) => arg.startsWith('--only='))) throw new Error('Write --only followed by a space, not --only=.');
  if (!args.includes('--only')) return undefined;
  const entries = list(option('only')) ?? [];
  if (!entries.length) throw new Error('--only needs type:id:path entries, separated by commas.');
  for (const entry of entries) {
    const [type, id, path] = entry.split(':');
    if (entry.split(':').length !== 3 || !path || !/^[0-9a-f-]{36}$/i.test(id ?? '')) throw new Error(`--only entry is not type:id:path: ${entry}`);
    if (!types.includes(type)) throw new Error(`--only entry ${entry} is not one of the chosen --types.`);
  }
  return entries;
};

const targets = async (): Promise<string[]> => {
  const { data, error } = await supabase.from('languages').select('code, is_default').order('sort_order');
  if (error) throw new Error(`Could not read languages (has the SQL migration been run?): ${error.message}`);
  return (data ?? []).filter((row) => !row.is_default).map((row) => String(row.code));
};

const selection = async () => {
  const all = await targets();
  const languages = list(option('languages')) ?? all;
  const unknownLanguages = languages.filter((code) => !all.includes(code));
  if (unknownLanguages.length) throw new Error(`Unknown language(s): ${unknownLanguages.join(', ')}`);
  const types = list(option('types')) ?? Object.keys(TRANSLATABLE);
  const unknownTypes = types.filter((type) => !Object.hasOwn(TRANSLATABLE, type));
  if (unknownTypes.length) throw new Error(`Unknown type(s): ${unknownTypes.join(', ')}. Known: ${Object.keys(TRANSLATABLE).join(', ')}`);
  const mode = (option('mode') ?? 'outdated') as Mode;
  if (!['missing', 'outdated', 'all'].includes(mode)) throw new Error('--mode is missing, outdated or all');
  return { languages, types, mode };
};

const printSpend = async () => {
  const spend = await spendSoFar();
  console.log(
    `Budget ${money(spend.budget_usd)} · spent ${money(spend.spent_usd)} · in progress ${money(spend.pending_usd)} · left ${money(spend.remaining_usd)}`
  );
};

const main = async () => {
  if (command === 'estimate' || command === 'submit') {
    const { languages, types, mode } = await selection();
    const model = option('model') ?? translationModel();
    const names = args.includes('--names');
    // --only tours:<id>:full_description,faqs:<id>:answer — those values only (with --mode all to redo current ones).
    const only = onlyFilter(types);
    const requests = await planWork(types, languages, mode, { names, only });
    const estimate = estimateWork(model, requests, true);
    console.log(`Model ${model} · ${languages.join(', ')} · ${types.length} type(s) · mode ${mode}`);
    console.log(
      `${estimate.requests} requests · ${estimate.units} pieces · ${estimate.characters.toLocaleString()} characters · about ${money(estimate.cost_usd)}`
    );
    for (const [code, row] of Object.entries(estimate.by_language)) {
      console.log(`  ${code}: ${row.requests} requests, ${row.characters.toLocaleString()} characters, ${money(row.cost_usd)}`);
    }
    await printSpend();
    if (command === 'estimate') return;
    if (!args.includes('--yes')) throw new Error('Add --yes to send this batch (it costs money).');
    if (!translationKeyConfigured()) throw new Error('TRANSLATION_ANTHROPIC_API_KEY is not set in this container.');
    const result = await submitRun(types, languages, mode, null, model, { names, only });
    if (result.reused) console.log(`Reused ${result.reused} translation(s) of text that only moved (free).`);
    console.log(`Sent. Run ${result.run_id}. The API saves it when it ends (most batches finish within the hour).`);
    return;
  }

  if (command === 'status') {
    const { data, error } = await supabase
      .from('translation_runs')
      .select('id, kind, status, languages, entity_types, batch_id, request_count, succeeded, failed, estimate_usd, cost_usd, error, created_at')
      .order('created_at', { ascending: false })
      .limit(15);
    if (error) throw new Error(error.message);
    const client = translationKeyConfigured() ? new Anthropic({ apiKey: process.env.TRANSLATION_ANTHROPIC_API_KEY }) : null;
    for (const run of data ?? []) {
      let progress = '';
      if (run.status === 'submitted' && run.batch_id && client) {
        const batch = await client.messages.batches.retrieve(run.batch_id);
        const counts = batch.request_counts;
        progress = ` · ${batch.processing_status}: ${counts.succeeded} done, ${counts.processing} working, ${counts.errored} errored`;
      }
      console.log(
        `${run.created_at.slice(0, 16)} ${run.id} ${run.kind} ${run.status} [${run.languages.join(',')}] ${run.request_count} req · est ${money(Number(run.estimate_usd))} · cost ${money(Number(run.cost_usd))}${progress}${run.error ? ` · ${run.error}` : ''}`
      );
    }
    await printSpend();
    return;
  }

  if (command === 'cancel' && args[1]) {
    await cancelRun(args[1]);
    console.log('Stopping. What already finished is still saved when the batch ends.');
    return;
  }

  console.log('Usage: translate.js estimate|submit|status|cancel <run-id> [--languages sw,de] [--types faqs] [--mode missing] [--model claude-opus-5-5] [--names] [--yes]');
};

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
