import type { SourceProfileInit } from "@smithy/core/config";
import { loadSharedConfigFiles } from "@smithy/core/config";
import type { ParsedIniData } from "@smithy/types";

import { loadEmptyDaemonCredentialProfiles } from "./findEmptyDaemonCredentialProfiles";

const CREDENTIAL_DAEMON_KEY = "credential_daemon";

const getOwnSection = (data: ParsedIniData, name: string) => (Object.hasOwn(data, name) ? data[name] : undefined);

/**
 * Merges the shared config and credentials files like parseKnownFiles: the credentials file wins, for
 * credential_daemon as for any other key.
 *
 * An empty `credential_daemon =` line gives "" (the ini parser drops that line) unless a file that wins
 * over it sets a value: the credentials file over the config file, and a value over an empty line in the
 * same file.
 * @internal
 */
export const loadProfiles = async (init: SourceProfileInit = {}): Promise<ParsedIniData> => {
  const { configFile = {}, credentialsFile = {} } = (await loadSharedConfigFiles(init)) ?? {};

  const profiles: ParsedIniData = {};
  for (const file of [configFile, credentialsFile]) {
    for (const [name, section] of Object.entries(file)) {
      profiles[name] = { ...getOwnSection(profiles, name), ...section };
    }
  }

  const empty = await loadEmptyDaemonCredentialProfiles(init);
  for (const name of empty.credentialsFile) {
    // The credentials file wins here too: `credential_daemon =` in the credentials file and
    // `credential_daemon = dev` in the config file give "", which is rejected as invalid.
    if (getOwnSection(credentialsFile, name)?.[CREDENTIAL_DAEMON_KEY] === undefined) {
      profiles[name] = { ...getOwnSection(profiles, name), [CREDENTIAL_DAEMON_KEY]: "" };
    }
  }
  for (const name of empty.configFile) {
    // For example, `credential_daemon =` in the config file and `credential_daemon = dev` in the credentials
    // file give "dev", the same as for a key with values in both files.
    if (getOwnSection(profiles, name)?.[CREDENTIAL_DAEMON_KEY] === undefined) {
      profiles[name] = { ...getOwnSection(profiles, name), [CREDENTIAL_DAEMON_KEY]: "" };
    }
  }

  return profiles;
};
