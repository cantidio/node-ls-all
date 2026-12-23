/** List roots and their children in input order. Flat results use depth-first preorder. */
declare function list(
  paths: readonly string[],
  options: list.Options & { flatten: true }
): Promise<list.FlatEntry[]>;
declare function list(
  paths: readonly string[],
  options?: list.Options & { flatten?: false }
): Promise<list.Entry[]>;
declare function list(
  paths: readonly string[],
  options?: list.Options
): Promise<list.Entry[] | list.FlatEntry[]>;

declare namespace list {
  interface Options {
    /** Visit subdirectories. Defaults to false. */
    recurse?: boolean;
    /** Omit the files property and return one row per entry. Defaults to false. */
    flatten?: boolean;
    /** Follow link targets, even outside the supplied roots. Defaults to false. */
    followSymlinks?: boolean;
  }

  interface FileMode {
    /** Owner execute/search bit (0o100). */
    exec: boolean;
    dir: boolean;
    /** True for a symbolic link or junction even when following its target. */
    link: boolean;
    socket: boolean;
  }

  interface FlatEntry {
    path: string;
    mode: FileMode;
  }

  interface Entry extends FlatEntry {
    /** Empty for leaves and directories that were not traversed. */
    files: Entry[];
  }
}

export = list;
