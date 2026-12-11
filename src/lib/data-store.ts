// SQL repository shared with SQLite tests; no framework or network dependencies.
export class DataStore {
  private readonly db: D1Database;
  private readonly slug: string;
  constructor(db: D1Database, slug: string) { this.db = db; this.slug = slug; }

  async projectId(): Promise<string> {
    const project = await this.db.prepare("SELECT id FROM projects WHERE slug = ?").bind(this.slug).first<{ id: string }>();
    if (!project) throw new Error("Projeto não encontrado no banco da Loê.");
    return project.id;
  }

  async authorizedUser(email: string) {
    return this.db.prepare("SELECT * FROM site_users WHERE project_id = ? AND email = ? AND active = 1")
      .bind(await this.projectId(), email.trim().toLowerCase()).first();
  }

  async userById(id: string) {
    return this.db.prepare("SELECT * FROM site_users WHERE project_id = ? AND id = ? AND active = 1")
      .bind(await this.projectId(), id).first();
  }

  async createActivation(userId: string, hash: string, expires: string) {
    const result = await this.db.prepare("UPDATE site_users SET activation_token_hash = ?, activation_expires_at = ?, updated_at = ? WHERE project_id = ? AND id = ? AND active = 1 AND password_hash IS NULL")
      .bind(hash, expires, new Date().toISOString(), await this.projectId(), userId).run();
    if (result.meta.changes !== 1) throw new Error("Não foi possível gerar o link de ativação.");
  }

  async userByActivation(hash: string) {
    return this.db.prepare("SELECT * FROM site_users WHERE project_id = ? AND activation_token_hash = ? AND active = 1 AND password_hash IS NULL")
      .bind(await this.projectId(), hash).first();
  }

  async activate(userId: string, tokenHash: string, passwordHash: string) {
    const now = new Date().toISOString();
    // Token consumption and password creation are one conditional write.
    const result = await this.db.prepare("UPDATE site_users SET password_hash = ?, activation_token_hash = NULL, activation_expires_at = NULL, last_login_at = ?, updated_at = ? WHERE project_id = ? AND id = ? AND active = 1 AND password_hash IS NULL AND activation_token_hash = ? AND julianday(activation_expires_at) > julianday(?)")
      .bind(passwordHash, now, now, await this.projectId(), userId, tokenHash, now).run();
    if (result.meta.changes !== 1) throw new Error("Este link é inválido ou expirou. Peça um novo acesso.");
  }

  async touchLogin(userId: string) {
    await this.db.prepare("UPDATE site_users SET last_login_at = ?, updated_at = ? WHERE project_id = ? AND id = ? AND active = 1")
      .bind(new Date().toISOString(), new Date().toISOString(), await this.projectId(), userId).run();
  }

  async briefing(userId: string) {
    const row = await this.db.prepare("SELECT * FROM briefings WHERE project_id = ? AND external_submission_id = ?")
      .bind(await this.projectId(), userId).first();
    if (!row) return null;
    const attachments = await this.db.prepare("SELECT id,kind,storage_path,file_name,mime_type,size_bytes,created_at FROM briefing_attachments WHERE briefing_id = ? ORDER BY created_at DESC")
      .bind(row.id).all();
    return { ...row, answers: JSON.parse(String(row.answers)), attachments: attachments.results };
  }

  async ensureBriefing(userId: string) {
    const projectId = await this.projectId();
    await this.db.prepare("INSERT INTO briefings(id,project_id,external_submission_id) VALUES(?,?,?) ON CONFLICT(project_id,external_submission_id) DO NOTHING")
      .bind(crypto.randomUUID(), projectId, userId).run();
    const result = await this.db.prepare("SELECT id FROM briefings WHERE project_id = ? AND external_submission_id = ?")
      .bind(projectId, userId).first<{ id: string }>();
    if (!result) throw new Error("Não foi possível iniciar o briefing.");
    return result.id;
  }

  async saveBriefing(userId: string, answers: unknown, status: string, specification: string) {
    const now = new Date().toISOString();
    const projectId = await this.projectId();
    const result = await this.db.prepare("INSERT INTO briefings(id,project_id,external_submission_id,status,answers,specification_markdown,submitted_at,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(project_id,external_submission_id) DO UPDATE SET status=excluded.status,answers=excluded.answers,specification_markdown=excluded.specification_markdown,submitted_at=excluded.submitted_at,updated_at=excluded.updated_at RETURNING id")
      .bind(crypto.randomUUID(), projectId, userId, status, JSON.stringify(answers), specification, status === "submitted" ? now : null, now).first<{ id: string }>();
    if (!result) throw new Error("Não foi possível salvar o briefing.");
    return result.id;
  }

  async log(briefingId: string, event: string, payload: Record<string, unknown>) {
    await this.db.prepare("INSERT INTO briefing_events(project_id,briefing_id,event_type,payload) VALUES(?,?,?,?)")
      .bind(await this.projectId(), briefingId, event, JSON.stringify(payload)).run();
  }

  async ownedAttachment(userId: string, id: string) {
    return this.db.prepare("SELECT a.* FROM briefing_attachments a JOIN briefings b ON b.id = a.briefing_id WHERE a.id = ? AND b.project_id = ? AND b.external_submission_id = ?")
      .bind(id, await this.projectId(), userId).first();
  }

  async addAttachment(userId: string, attachment: { id: string; kind: string; storage_path: string; file_name: string; mime_type: string; size_bytes: number }) {
    const briefingId = await this.ensureBriefing(userId);
    await this.db.prepare("INSERT INTO briefing_attachments(id,briefing_id,kind,storage_path,file_name,mime_type,size_bytes) VALUES(?,?,?,?,?,?,?)")
      .bind(attachment.id, briefingId, attachment.kind, attachment.storage_path, attachment.file_name, attachment.mime_type, attachment.size_bytes).run();
    return briefingId;
  }

  async deleteAttachment(userId: string, id: string) {
    await this.db.prepare("DELETE FROM briefing_attachments WHERE id = ? AND briefing_id IN (SELECT id FROM briefings WHERE project_id = ? AND external_submission_id = ?)")
      .bind(id, await this.projectId(), userId).run();
  }
}
