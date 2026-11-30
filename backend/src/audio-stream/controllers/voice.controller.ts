import { Controller, Get, Query, Res, BadRequestException } from '@nestjs/common';
import { Response } from 'express';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const escapeXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/**
 * Microsoft Edge Read Aloud(Neural) 기반 한국어 AI 음성 안내.
 * GET /voice/speak?text=... → audio/mpeg 스트림
 */
@Controller('voice')
export class VoiceController {
  @Get('speak')
  async speak(@Query('text') text: string, @Res() res: Response) {
    if (!text || !text.trim()) {
      throw new BadRequestException('text 파라미터가 필요합니다.');
    }
    const tts = new MsEdgeTTS({
      connectionTimeoutMs: 10000,
      synthesisTimeoutMs: 30000,
    });
    await tts.setMetadata(
      process.env.TTS_VOICE || 'ko-KR-SunHiNeural',
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
    );
    const { audioStream } = tts.toStream(escapeXml(text.trim().slice(0, 500)));

    const chunks: Buffer[] = [];
    const done = new Promise<void>((resolve, reject) => {
      audioStream.on('data', (d: Buffer) => chunks.push(d));
      audioStream.on('close', resolve);
      audioStream.on('error', reject);
    });
    res.set({
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'public, max-age=3600',
    });
    // 클라이언트가 중간에 끊어도 서버 스트림 정리
    res.on('close', () => audioStream.destroy());
    await done;
    res.send(Buffer.concat(chunks));
  }
}
