import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Resource } from '../entities';

export interface ResourceInput {
  kind?: 'score' | 'book' | 'website' | 'audio' | 'video';
  title: string;
  composer?: string;
  description?: string;
  url?: string | null;
  notation?: string;
  difficulty?: number;
  tags?: string;
}

@Injectable()
export class ResourcesService {
  constructor(
    @InjectRepository(Resource) private readonly resources: Repository<Resource>,
  ) {}

  async list(kind?: string) {
    const where: any = {};
    if (kind && kind !== 'all') where.kind = kind;
    return this.resources.find({
      where,
      order: { kind: 'ASC', createdAt: 'DESC' },
    });
  }

  async get(id: string) {
    const resource = await this.resources.findOne({ where: { id } });
    if (!resource) throw new NotFoundException('资料不存在');
    return resource;
  }

  async create(userId: string, input: ResourceInput) {
    const resource = this.resources.create({
      createdBy: userId,
      kind: input.kind ?? 'score',
      title: input.title,
      composer: input.composer ?? '',
      description: input.description ?? '',
      url: input.url ?? null,
      notation: input.notation ?? '',
      difficulty: input.difficulty ?? 3,
      tags: input.tags ?? '',
    });
    return this.resources.save(resource);
  }

  async update(id: string, input: Partial<ResourceInput>) {
    const resource = await this.get(id);
    Object.assign(resource, {
      kind: input.kind ?? resource.kind,
      title: input.title ?? resource.title,
      composer: input.composer ?? resource.composer,
      description: input.description ?? resource.description,
      url: input.url !== undefined ? input.url : resource.url,
      notation: input.notation ?? resource.notation,
      difficulty: input.difficulty ?? resource.difficulty,
      tags: input.tags ?? resource.tags,
    });
    return this.resources.save(resource);
  }

  async remove(id: string) {
    await this.resources.delete({ id });
    return { ok: true };
  }

  /* ---------- 导入导出 ---------- */

  export() {
    return {
      __app: 'flute-lesson-resources',
      __version: 1,
      exportedAt: new Date().toISOString(),
      resources: this.resources.find({
        order: { kind: 'ASC', createdAt: 'DESC' },
      }),
    };
  }

  async import(payload: any) {
    if (!payload || !Array.isArray(payload.resources)) {
      throw new NotFoundException('不是有效的资料文件');
    }
    let imported = 0;
    for (const item of payload.resources) {
      if (!item?.title) continue;
      // 同标题同类型视为重复，跳过
      const exists = await this.resources.findOne({
        where: { title: item.title, kind: item.kind ?? 'score' },
      });
      if (exists) continue;

      await this.resources.save(
        this.resources.create({
          createdBy: item.createdBy ?? '',
          kind: item.kind ?? 'score',
          title: item.title,
          composer: item.composer ?? '',
          description: item.description ?? '',
          url: item.url ?? null,
          notation: item.notation ?? '',
          difficulty: item.difficulty ?? 3,
          tags: item.tags ?? '',
        }),
      );
      imported++;
    }
    return { imported };
  }
}
