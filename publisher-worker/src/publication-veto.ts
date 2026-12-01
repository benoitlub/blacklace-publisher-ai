export function publicationVeto(input: Record<string, unknown>): boolean {
  const approval = input.approval as {status?: string} | undefined;
  const policy = input.authorizationPolicy as {externalAction?: string} | undefined;
  return input.humanVeto === true || approval?.status === 'rejected' ||
    (policy?.externalAction === 'requires-human-approval' && input.dryRun !== true);
}
